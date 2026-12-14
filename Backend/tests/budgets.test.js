import request from "supertest";
import { connectTestDB, clearTestDB, closeTestDB } from "./setup.js";
import app from "../app.js";

describe("Phase 2: Budgets, Aggregation Summary, Alerts & Forecast", () => {
    let token;
    let diningCatId;
    let transportCatId;
    let shoppingCatId;

    beforeAll(async () => {
        await connectTestDB();
    });

    beforeEach(async () => {
        await clearTestDB();
        await request(app).post("/api/v1/auth/register").send({
            name: "Bob",
            email: "bob@example.com",
            password: "password123",
        });
        const loginRes = await request(app).post("/api/v1/auth/login").send({
            email: "bob@example.com",
            password: "password123",
        });
        token = loginRes.body.data.accessToken;

        const catRes = await request(app)
            .get("/api/v1/categories")
            .set("Authorization", `Bearer ${token}`);
        const cats = catRes.body.data.data;
        diningCatId = cats.find((c) => c.name === "Dining Out")._id;
        transportCatId = cats.find((c) => c.name === "Transport")._id;
        shoppingCatId = cats.find((c) => c.name === "Shopping")._id;
    });

    afterAll(async () => {
        await closeTestDB();
    });

    test("enforces unique (user, category, month) and computes summary statuses + past/future/empty forecasts", async () => {
        const pastMonth = "2024-02";

        const b1 = await request(app)
            .post("/api/v1/budgets")
            .set("Authorization", `Bearer ${token}`)
            .send({ category: diningCatId, month: pastMonth, limitAmount: 1000 });
        expect(b1.status).toBe(201);

        const dup = await request(app)
            .post("/api/v1/budgets")
            .set("Authorization", `Bearer ${token}`)
            .send({ category: diningCatId, month: pastMonth, limitAmount: 2000 });
        expect(dup.status).toBe(409);

        await request(app)
            .post("/api/v1/budgets")
            .set("Authorization", `Bearer ${token}`)
            .send({ category: transportCatId, month: pastMonth, limitAmount: 1000 });

        await request(app)
            .post("/api/v1/budgets")
            .set("Authorization", `Bearer ${token}`)
            .send({ category: shoppingCatId, month: pastMonth, limitAmount: 1000 });

        // Dining Out: 500 -> 50% (ok)
        await request(app)
            .post("/api/v1/transactions")
            .set("Authorization", `Bearer ${token}`)
            .send({ amount: 500, type: "expense", category: diningCatId, date: "2024-02-10" });

        // Transport: 850 -> 85% (warning) + budgetAlert returned
        const warnTx = await request(app)
            .post("/api/v1/transactions")
            .set("Authorization", `Bearer ${token}`)
            .send({ amount: 850, type: "expense", category: transportCatId, date: "2024-02-12" });
        expect(warnTx.status).toBe(201);
        expect(warnTx.body.data.budgetAlert.status).toBe("warning");
        expect(warnTx.body.data.budgetAlert.percentUsed).toBe(85);

        // Shopping: 1200 -> 120% (exceeded) + budgetAlert returned
        const excTx = await request(app)
            .post("/api/v1/transactions")
            .set("Authorization", `Bearer ${token}`)
            .send({ amount: 1200, type: "expense", category: shoppingCatId, date: "2024-02-15" });
        expect(excTx.body.data.budgetAlert.status).toBe("exceeded");

        const summaryRes = await request(app)
            .get(`/api/v1/budgets/summary?month=${pastMonth}`)
            .set("Authorization", `Bearer ${token}`);

        expect(summaryRes.status).toBe(200);
        const data = summaryRes.body.data;
        expect(data.isPastMonth).toBe(true);
        expect(data.daysInMonth).toBe(29); // 2024 leap year

        const byName = Object.fromEntries(data.categories.map((c) => [c.categoryName, c]));
        expect(byName["Dining Out"].status).toBe("ok");
        expect(byName["Dining Out"].projectedMonthEnd).toBe(500);
        expect(byName["Transport"].status).toBe("warning");
        expect(byName["Shopping"].status).toBe("exceeded");
        expect(byName["Shopping"].remaining).toBe(-200);

        // Empty future month
        const futureRes = await request(app)
            .get("/api/v1/budgets/summary?month=2030-05")
            .set("Authorization", `Bearer ${token}`);
        expect(futureRes.status).toBe(200);
        expect(futureRes.body.data.isFutureMonth).toBe(true);
        expect(futureRes.body.data.categories).toEqual([]);
        expect(futureRes.body.data.overall.projectedMonthEnd).toBe(0);
    });
});
