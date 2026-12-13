const request = require("supertest");
const bcrypt = require("bcryptjs");
const { createDatabase } = require("../src/db");
const { createApp } = require("../src/app");

describe("Authenticated API", () => {
  let db;
  let app;
  let tokenA;
  let tokenB;
  let noteAId;

  beforeAll(async () => {
    db = createDatabase(":memory:");
    app = createApp({ db, jwtSecret: "test-secret-that-is-long-enough-for-jwt" });

    const userA = await request(app)
      .post("/api/auth/register")
      .send({ email: "alice@example.com", password: "password123" });
    expect(userA.status).toBe(201);
    tokenA = userA.body.token;

    const userB = await request(app)
      .post("/api/auth/register")
      .send({ email: "bob@example.com", password: "password456" });
    expect(userB.status).toBe(201);
    tokenB = userB.body.token;

    const createdNote = await request(app)
      .post("/api/notes")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ title: "Alice private note", body: "Only Alice should see this" });

    expect(createdNote.status).toBe(201);
    noteAId = createdNote.body.note.id;
  });

  afterAll(() => {
    db.close();
  });

  test("registers users and stores a hashed password", async () => {
    const row = db.prepare(
      "SELECT password_hash FROM users WHERE email = ?"
    ).get("alice@example.com");

    expect(row.password_hash).not.toBe("password123");
    expect(await bcrypt.compare("password123", row.password_hash)).toBe(true);
  });

  test("rejects invalid registration input", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({ email: "not-an-email", password: "short" });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });

  test("rejects duplicate email registration", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({ email: "alice@example.com", password: "password123" });

    expect(response.status).toBe(409);
  });

  test("logs in with correct credentials", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: "alice@example.com", password: "password123" });

    expect(response.status).toBe(200);
    expect(response.body.token).toBeTruthy();
  });

  test("rejects incorrect login credentials", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: "alice@example.com", password: "wrong-password" });

    expect(response.status).toBe(401);
  });

  test("rejects requests without a token", async () => {
    const response = await request(app).get("/api/notes");
    expect(response.status).toBe(401);
  });

  test("allows an authenticated user to read their own notes", async () => {
    const response = await request(app)
      .get("/api/notes")
      .set("Authorization", `Bearer ${tokenA}`);

    expect(response.status).toBe(200);
    expect(response.body.notes).toHaveLength(1);
    expect(response.body.notes[0].title).toBe("Alice private note");
  });

  test("does not expose another user's note", async () => {
    const response = await request(app)
      .get(`/api/notes/${noteAId}`)
      .set("Authorization", `Bearer ${tokenB}`);

    expect(response.status).toBe(404);
  });

  test("rejects an invalid or expired token", async () => {
    const response = await request(app)
      .get("/api/notes")
      .set("Authorization", "Bearer invalid-token");

    expect(response.status).toBe(401);
  });

  test("rejects malformed note input", async () => {
    const response = await request(app)
      .post("/api/notes")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ title: "", body: 123 });

    expect(response.status).toBe(400);
  });

  test("returns JSON 404 for an unknown route", async () => {
    const response = await request(app).get("/does-not-exist");
    expect(response.status).toBe(404);
    expect(response.body.error).toBe("Route not found");
  });
});
