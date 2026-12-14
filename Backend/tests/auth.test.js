import request from "supertest";
import { connectTestDB, clearTestDB, closeTestDB } from "./setup.js";
import app from "../app.js";

describe("Phase 1: Auth & Security", () => {
    beforeAll(async () => {
        await connectTestDB();
    });

    afterEach(async () => {
        await clearTestDB();
    });

    afterAll(async () => {
        await closeTestDB();
    });

    const userPayload = {
        name: "Taha Test",
        email: "taha@example.com",
        password: "password123",
    };

    test("registers a new user and rejects invalid/duplicate payloads", async () => {
        const badRes = await request(app)
            .post("/api/v1/auth/register")
            .send({ name: "A", email: "not-an-email", password: "123" });
        expect(badRes.status).toBe(400);

        const res = await request(app).post("/api/v1/auth/register").send(userPayload);
        expect(res.status).toBe(201);
        expect(res.body.data.email).toBe("taha@example.com");
        expect(res.body.data.password).toBeUndefined();

        const dupRes = await request(app).post("/api/v1/auth/register").send(userPayload);
        expect(dupRes.status).toBe(409);
    });

    test("login sets httpOnly SameSite refresh cookie and returns access token; refresh & logout work", async () => {
        await request(app).post("/api/v1/auth/register").send(userPayload);

        const agent = request.agent(app);
        const loginRes = await agent.post("/api/v1/auth/login").send({
            email: userPayload.email,
            password: userPayload.password,
        });

        expect(loginRes.status).toBe(200);
        expect(loginRes.body.data.accessToken).toBeTruthy();

        const cookies = loginRes.headers["set-cookie"] || [];
        const refreshCookie = cookies.find((c) => c.startsWith("refreshToken="));
        expect(refreshCookie).toBeTruthy();
        expect(refreshCookie.toLowerCase()).toContain("httponly");
        expect(refreshCookie.toLowerCase()).toContain("samesite");

        // Helmet header check
        expect(loginRes.headers["x-content-type-options"]).toBe("nosniff");

        // Refresh endpoint issues a new access token using the cookie
        const refreshRes = await agent.post("/api/v1/auth/refresh");
        expect(refreshRes.status).toBe(200);
        expect(refreshRes.body.data.accessToken).toBeTruthy();

        // Logout revokes refresh token and clears cookie
        const logoutRes = await agent.post("/api/v1/auth/logout");
        expect(logoutRes.status).toBe(200);

        const refreshAfterLogout = await agent.post("/api/v1/auth/refresh");
        expect(refreshAfterLogout.status).toBe(401);
    });

    test("CORS rejects disallowed origin and allows configured origin", async () => {
        const allowed = await request(app)
            .get("/api/v1/categories")
            .set("Origin", "http://localhost:5173");
        expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
        expect(allowed.headers["access-control-allow-credentials"]).toBe("true");

        const blocked = await request(app)
            .get("/api/v1/categories")
            .set("Origin", "https://evil.example.com");
        expect(blocked.status).toBe(403);
    });
});
