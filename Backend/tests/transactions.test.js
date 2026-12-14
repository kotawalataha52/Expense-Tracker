import request from "supertest";
import { connectTestDB, clearTestDB, closeTestDB } from "./setup.js";
import app from "../app.js";

describe("Phase 1: Transactions CRUD, Validation, Pagination, Sorting & Search", () => {
    let token;
    let diningCatId;
    let transportCatId;

    beforeAll(async () => {
        await connectTestDB();
    });

    beforeEach(async () => {
        await clearTestDB();
        await request(app).post("/api/v1/auth/register").send({
            name: "Alice",
            email: "alice@example.com",
            password: "password123",
        });
        const loginRes = await request(app).post("/api/v1/auth/login").send({
            email: "alice@example.com",
            password: "password123",
        });
        token = loginRes.body.data.accessToken;

        const catRes = await request(app)
            .get("/api/v1/categories")
            .set("Authorization", `Bearer ${token}`);
        const cats = catRes.body.data.data;
        diningCatId = cats.find((c) => c.name === "Dining Out")._id;
        transportCatId = cats.find((c) => c.name === "Transport")._id;
    });

    afterAll(async () => {
        await closeTestDB();
    });

    test("validates payloads and supports CRUD on transactions", async () => {
        const invalidRes = await request(app)
            .post("/api/v1/transactions")
            .set("Authorization", `Bearer ${token}`)
            .send({ amount: -10, type: "expense", category: "bad-id" });
        expect(invalidRes.status).toBe(400);

        const createRes = await request(app)
            .post("/api/v1/transactions")
            .set("Authorization", `Bearer ${token}`)
            .send({
                amount: 450,
                type: "expense",
                category: diningCatId,
                note: "Zomato lunch",
                date: "2026-04-10",
            });
        expect(createRes.status).toBe(201);
        const txId = createRes.body.data._id;

        const updateRes = await request(app)
            .put(`/api/v1/transactions/${txId}`)
            .set("Authorization", `Bearer ${token}`)
            .send({ amount: 500, note: "Zomato dinner" });
        expect(updateRes.status).toBe(200);
        expect(updateRes.body.data.amount).toBe(500);

        const delRes = await request(app)
            .delete(`/api/v1/transactions/${txId}`)
            .set("Authorization", `Bearer ${token}`);
        expect(delRes.status).toBe(200);
    });

    test("supports server-side pagination, sorting, search (q), category, and date range (from/to)", async () => {
        const seed = [
            { amount: 100, type: "expense", category: diningCatId, note: "Coffee shop", date: "2026-04-01" },
            { amount: 500, type: "expense", category: diningCatId, note: "Pizza dinner", date: "2026-04-05" },
            { amount: 250, type: "expense", category: transportCatId, note: "Uber ride", date: "2026-04-10" },
            { amount: 800, type: "expense", category: transportCatId, note: "Flight ticket", date: "2026-04-15" },
            { amount: 300, type: "expense", category: diningCatId, note: "Bakery", date: "2026-04-20" },
        ];
        for (const item of seed) {
            await request(app)
                .post("/api/v1/transactions")
                .set("Authorization", `Bearer ${token}`)
                .send(item);
        }

        // Pagination & sorting
        const page1 = await request(app)
            .get("/api/v1/transactions?page=1&limit=2&sortBy=amount&order=desc")
            .set("Authorization", `Bearer ${token}`);
        expect(page1.status).toBe(200);
        expect(page1.body.data.transactions).toHaveLength(2);
        expect(page1.body.data.transactions[0].amount).toBe(800);
        expect(page1.body.data.pagination.total).toBe(5);
        expect(page1.body.data.pagination.totalPages).toBe(3);

        // Search q
        const searchRes = await request(app)
            .get("/api/v1/transactions?q=uber")
            .set("Authorization", `Bearer ${token}`);
        expect(searchRes.body.data.transactions).toHaveLength(1);
        expect(searchRes.body.data.transactions[0].note).toBe("Uber ride");

        // Date range from/to + category
        const rangeRes = await request(app)
            .get(`/api/v1/transactions?category=${diningCatId}&from=2026-04-02&to=2026-04-19`)
            .set("Authorization", `Bearer ${token}`);
        expect(rangeRes.body.data.transactions).toHaveLength(1);
        expect(rangeRes.body.data.transactions[0].note).toBe("Pizza dinner");
    });
});
