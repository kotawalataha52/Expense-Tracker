import path from "path";
import request from "supertest";
import { connectTestDB, clearTestDB, closeTestDB } from "./setup.js";
import app from "../app.js";
import { categorizeDescription, normalizeMerchant } from "../utils/categorizer.js";
import { Transaction } from "../models/Transaction.model.js";

describe("Phase 3: CSV Import & Auto-Categorization", () => {
    let token;

    beforeAll(async () => {
        await connectTestDB();
    });

    beforeEach(async () => {
        await clearTestDB();
        await request(app).post("/api/v1/auth/register").send({
            name: "Charlie",
            email: "charlie@example.com",
            password: "password123",
        });
        const loginRes = await request(app).post("/api/v1/auth/login").send({
            email: "charlie@example.com",
            password: "password123",
        });
        token = loginRes.body.data.accessToken;
    });

    afterAll(async () => {
        await closeTestDB();
    });

    test("categorizer normalizes UPI/punctuation/numbers and checks learned rules before built-in keywords", () => {
        expect(normalizeMerchant("UPI/DR/432198765432/ZOMATO/zomato@okaxis")).toBe("ZOMATO");
        expect(categorizeDescription("UPI/432198/SWIGGY@ybl").categoryName).toBe("Dining Out");
        expect(categorizeDescription("UBER INDIA 9988").categoryName).toBe("Transport");
        expect(categorizeDescription("AMAZON PAY 1234").categoryName).toBe("Shopping");
        expect(categorizeDescription("AIRTEL BILL 9876543210").categoryName).toBe("Utilities");
        expect(categorizeDescription("NEFT CR ACME SALARY").categoryName).toBe("Salary");
        expect(categorizeDescription("RANDOM UNKNOWN MERCHANT").categoryName).toBe("Uncategorized");

        const learned = [{ merchantKey: "ZOMATO", category: "Entertainment" }];
        expect(categorizeDescription("UPI/ZOMATO", learned).categoryName).toBe("Entertainment");
    });

    test("preview parses sample CSV without saving; confirm imports, skips duplicates, and learns merchant rules", async () => {
        const samplePath = path.resolve(process.cwd(), "Backend/sample_statement.csv");
        const previewRes = await request(app)
            .post("/api/v1/import/preview")
            .set("Authorization", `Bearer ${token}`)
            .attach("file", samplePath);

        expect(previewRes.status).toBe(200);
        expect(previewRes.body.data.detectedFormat).toBe("separate_debit_credit");
        expect(previewRes.body.data.rows.length).toBe(8);

        // Nothing saved during preview
        const countAfterPreview = await Transaction.countDocuments();
        expect(countAfterPreview).toBe(0);

        const rows = previewRes.body.data.rows;
        const zomatoRow = rows.find((r) => r.description.includes("ZOMATO"));
        expect(zomatoRow.suggestedCategory).toBe("Dining Out");

        // User overrides LOCAL BOOKSTORE from Uncategorized -> Shopping
        const confirmRows = rows.map((r) => ({
            date: r.date,
            description: r.description,
            amount: r.amount,
            type: r.type,
            category: r.description.includes("LOCAL BOOKSTORE") ? "Shopping" : r.suggestedCategory,
            suggestedCategory: r.suggestedCategory,
            merchantKey: r.merchantKey,
        }));

        const confirmRes = await request(app)
            .post("/api/v1/import/confirm")
            .set("Authorization", `Bearer ${token}`)
            .send({ rows: confirmRows });

        expect(confirmRes.status).toBe(201);
        expect(confirmRes.body.data).toEqual({ inserted: 8, skippedDuplicates: 0 });

        // Re-importing same rows skips all as duplicates
        const dupConfirm = await request(app)
            .post("/api/v1/import/confirm")
            .set("Authorization", `Bearer ${token}`)
            .send({ rows: confirmRows });
        expect(dupConfirm.status).toBe(201);
        expect(dupConfirm.body.data).toEqual({ inserted: 0, skippedDuplicates: 8 });

        // Previewing a new CSV with single signed amount column and DD-MM-YY dates uses learned rule
        const signedCsv = [
            "Date,Narration,Amount",
            "14-04-26,POS 9988 LOCAL BOOKSTORE,-550.00",
            "2026-04-15,FREELANCE PAYOUT,12000.00",
        ].join("\n");

        const signedPreview = await request(app)
            .post("/api/v1/import/preview")
            .set("Authorization", `Bearer ${token}`)
            .attach("file", Buffer.from(signedCsv, "utf8"), {
                filename: "signed.csv",
                contentType: "text/csv",
            });

        expect(signedPreview.status).toBe(200);
        expect(signedPreview.body.data.detectedFormat).toBe("signed_amount");
        const learnedRow = signedPreview.body.data.rows[0];
        expect(learnedRow.date).toBe("2026-04-14");
        expect(learnedRow.type).toBe("expense");
        expect(learnedRow.suggestedCategory).toBe("Shopping");
        expect(learnedRow.categorySource).toBe("learned");
    });

    test("rejects non-CSV uploads", async () => {
        const res = await request(app)
            .post("/api/v1/import/preview")
            .set("Authorization", `Bearer ${token}`)
            .attach("file", Buffer.from("not a csv"), {
                filename: "notes.txt",
                contentType: "text/plain",
            });
        expect(res.status).toBe(400);
    });
});
