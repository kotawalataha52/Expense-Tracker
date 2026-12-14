import request from "supertest";
import { connectTestDB, clearTestDB, closeTestDB } from "./setup.js";
import app from "../app.js";
import { computeSplits, simplifyDebts } from "../utils/simplifyDebts.js";

describe("Phase 4: Debt Simplification Unit Tests", () => {
    test("circular debts of equal size cancel out to zero transfers", () => {
        const expenses = [
            { paidBy: "A", amount: 10000, splits: [{ user: "B", amount: 10000 }] },
            { paidBy: "B", amount: 10000, splits: [{ user: "C", amount: 10000 }] },
            { paidBy: "C", amount: 10000, splits: [{ user: "A", amount: 10000 }] },
        ];
        const { netBalances, transfers } = simplifyDebts(expenses, ["A", "B", "C"]);
        expect(netBalances).toEqual({ A: 0, B: 0, C: 0 });
        expect(transfers).toEqual([]);
    });

    test("everyone settled produces zero transfers", () => {
        const expenses = [
            {
                paidBy: "A",
                amount: 20000,
                splits: [{ user: "A", amount: 10000 }, { user: "B", amount: 10000 }],
            },
            {
                paidBy: "B",
                amount: 10000,
                splits: [{ user: "A", amount: 10000 }],
            },
        ];
        const { transfers } = simplifyDebts(expenses, ["A", "B"]);
        expect(transfers).toEqual([]);
    });

    test("one payer for all generates N-1 transfers", () => {
        const splits = computeSplits({
            amountPaise: 40000,
            splitType: "equal",
            participants: ["A", "B", "C", "D"],
        });
        const expenses = [{ paidBy: "A", amount: 40000, splits }];
        const { transfers } = simplifyDebts(expenses, ["A", "B", "C", "D"]);

        expect(transfers).toHaveLength(3);
        transfers.forEach((t) => {
            expect(t.to).toBe("A");
            expect(t.amount).toBe(10000);
        });
    });

    test("uneven splits assign rounding remainder deterministically in integer paise", () => {
        const splits1 = computeSplits({
            amountPaise: 10000,
            splitType: "equal",
            participants: ["u3", "u1", "u2"],
        });
        const splits2 = computeSplits({
            amountPaise: 10000,
            splitType: "equal",
            participants: ["u2", "u3", "u1"],
        });
        expect(splits1).toEqual(splits2);
        expect(splits1).toEqual([
            { user: "u1", amount: 3334 },
            { user: "u2", amount: 3333 },
            { user: "u3", amount: 3333 },
        ]);
        expect(splits1.reduce((a, b) => a + b.amount, 0)).toBe(10000);
    });

    test("percentage split allocates remainder deterministically and exact split rejects mismatch", () => {
        const pctSplits = computeSplits({
            amountPaise: 10001,
            splitType: "percentage",
            splits: [
                { user: "u1", percentage: 50 },
                { user: "u2", percentage: 50 },
            ],
        });
        expect(pctSplits.reduce((a, b) => a + b.amount, 0)).toBe(10001);

        expect(() =>
            computeSplits({
                amountPaise: 10000,
                splitType: "exact",
                splits: [
                    { user: "u1", amount: 4000 },
                    { user: "u2", amount: 5000 },
                ],
            })
        ).toThrow();
    });
});

describe("Phase 4: Groups API Integration Tests", () => {
    let tahaToken;
    let rahulToken;
    let tahaId;
    let rahulId;

    beforeAll(async () => {
        await connectTestDB();
    });

    beforeEach(async () => {
        await clearTestDB();
        const r1 = await request(app).post("/api/v1/auth/register").send({
            name: "Taha",
            email: "taha@group.com",
            password: "password123",
        });
        tahaId = r1.body.data._id;
        const l1 = await request(app).post("/api/v1/auth/login").send({
            email: "taha@group.com",
            password: "password123",
        });
        tahaToken = l1.body.data.accessToken;

        const r2 = await request(app).post("/api/v1/auth/register").send({
            name: "Rahul",
            email: "rahul@group.com",
            password: "password123",
        });
        rahulId = r2.body.data._id;
        const l2 = await request(app).post("/api/v1/auth/login").send({
            email: "rahul@group.com",
            password: "password123",
        });
        rahulToken = l2.body.data.accessToken;
    });

    afterAll(async () => {
        await closeTestDB();
    });

    test("creates group, joins via invite code, adds expenses, computes balances, and settles debt", async () => {
        const groupRes = await request(app)
            .post("/api/v1/groups")
            .set("Authorization", `Bearer ${tahaToken}`)
            .send({ name: "Goa Trip" });
        expect(groupRes.status).toBe(201);
        const groupId = groupRes.body.data._id;
        const inviteCode = groupRes.body.data.inviteCode;

        // Rahul joins by invite code
        const joinRes = await request(app)
            .post("/api/v1/groups/join")
            .set("Authorization", `Bearer ${rahulToken}`)
            .send({ inviteCode });
        expect(joinRes.status).toBe(200);
        expect(joinRes.body.data.members).toHaveLength(2);

        // Taha pays ₹900 (90000 paise) split equally -> Rahul owes ₹450 (45000 paise)
        const expRes = await request(app)
            .post(`/api/v1/groups/${groupId}/expenses`)
            .set("Authorization", `Bearer ${tahaToken}`)
            .send({
                paidBy: tahaId,
                amount: 90000,
                description: "Hotel booking",
                splitType: "equal",
            });
        expect(expRes.status).toBe(201);

        // Reject invalid exact split sum
        const badExp = await request(app)
            .post(`/api/v1/groups/${groupId}/expenses`)
            .set("Authorization", `Bearer ${tahaToken}`)
            .send({
                paidBy: tahaId,
                amount: 10000,
                description: "Bad split",
                splitType: "exact",
                splits: [{ user: tahaId, amount: 5000 }, { user: rahulId, amount: 4000 }],
            });
        expect(badExp.status).toBe(400);

        const balRes = await request(app)
            .get(`/api/v1/groups/${groupId}/balances`)
            .set("Authorization", `Bearer ${tahaToken}`);
        expect(balRes.status).toBe(200);
        expect(balRes.body.data.simplifiedPayments).toHaveLength(1);
        expect(balRes.body.data.simplifiedPayments[0].from._id).toBe(rahulId);
        expect(balRes.body.data.simplifiedPayments[0].to._id).toBe(tahaId);
        expect(balRes.body.data.simplifiedPayments[0].amount).toBe(45000);

        // Settle up ₹450
        const settleRes = await request(app)
            .post(`/api/v1/groups/${groupId}/settle`)
            .set("Authorization", `Bearer ${rahulToken}`)
            .send({ from: rahulId, to: tahaId, amount: 45000 });
        expect(settleRes.status).toBe(201);

        const balAfter = await request(app)
            .get(`/api/v1/groups/${groupId}/balances`)
            .set("Authorization", `Bearer ${tahaToken}`);
        expect(balAfter.body.data.simplifiedPayments).toEqual([]);
    });
});
