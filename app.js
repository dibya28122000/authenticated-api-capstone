const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

function createApp({ db, jwtSecret = process.env.JWT_SECRET } = {}) {
  if (!db) throw new Error("A database connection is required");
  if (!jwtSecret) throw new Error("JWT_SECRET must be configured");

  const app = express();
  app.use(express.json());

  function createToken(user) {
    return jwt.sign(
      { sub: String(user.id), email: user.email },
      jwtSecret,
      { expiresIn: process.env.JWT_EXPIRES_IN || "1h" }
    );
  }

  function authenticateToken(req, res, next) {
    const header = req.headers.authorization || "";
    const [scheme, token] = header.split(" ");

    if (scheme !== "Bearer" || !token) {
      return res.status(401).json({
        success: false,
        error: "Authentication token required"
      });
    }

    try {
      const payload = jwt.verify(token, jwtSecret);
      req.user = { id: Number(payload.sub), email: payload.email };
      next();
    } catch {
      return res.status(401).json({
        success: false,
        error: "Invalid or expired token"
      });
    }
  }

  app.get("/", (req, res) => {
    res.json({ success: true, message: "Authenticated API is running" });
  });

  app.post("/api/auth/register", async (req, res, next) => {
    try {
      const { email, password } = req.body || {};

      if (
        typeof email !== "string" ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        typeof password !== "string" ||
        password.length < 8
      ) {
        return res.status(400).json({
          success: false,
          error: "A valid email and password of at least 8 characters are required"
        });
      }

      const normalizedEmail = email.trim().toLowerCase();
      const passwordHash = await bcrypt.hash(password, 12);

      let result;
      try {
        result = db.prepare(
          "INSERT INTO users (email, password_hash) VALUES (?, ?)"
        ).run(normalizedEmail, passwordHash);
      } catch (error) {
        if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
          return res.status(409).json({
            success: false,
            error: "An account with this email already exists"
          });
        }
        throw error;
      }

      const user = { id: Number(result.lastInsertRowid), email: normalizedEmail };
      return res.status(201).json({
        success: true,
        user,
        token: createToken(user)
      });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/auth/login", async (req, res, next) => {
    try {
      const { email, password } = req.body || {};

      if (typeof email !== "string" || typeof password !== "string") {
        return res.status(400).json({
          success: false,
          error: "Email and password are required"
        });
      }

      const user = db.prepare(
        "SELECT id, email, password_hash FROM users WHERE email = ?"
      ).get(email.trim().toLowerCase());

      if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        return res.status(401).json({
          success: false,
          error: "Invalid email or password"
        });
      }

      return res.json({
        success: true,
        user: { id: user.id, email: user.email },
        token: createToken(user)
      });
    } catch (error) {
      next(error);
    }
  });

  // Each note is scoped to the authenticated user's ID.
  app.get("/api/notes", authenticateToken, (req, res) => {
    const notes = db.prepare(
      "SELECT id, title, body, created_at FROM notes WHERE user_id = ? ORDER BY id"
    ).all(req.user.id);

    res.json({ success: true, notes });
  });

  app.post("/api/notes", authenticateToken, (req, res) => {
    const { title, body = "" } = req.body || {};

    if (
      typeof title !== "string" || !title.trim() ||
      typeof body !== "string"
    ) {
      return res.status(400).json({
        success: false,
        error: "A non-empty title and a text body are required"
      });
    }

    const result = db.prepare(
      "INSERT INTO notes (user_id, title, body) VALUES (?, ?, ?)"
    ).run(req.user.id, title.trim(), body);

    const note = db.prepare(
      "SELECT id, title, body, created_at FROM notes WHERE id = ? AND user_id = ?"
    ).get(result.lastInsertRowid, req.user.id);

    res.status(201).json({ success: true, note });
  });

  app.get("/api/notes/:id", authenticateToken, (req, res) => {
    const noteId = Number(req.params.id);
    if (!Number.isInteger(noteId) || noteId < 1) {
      return res.status(400).json({ success: false, error: "Invalid note ID" });
    }

    const note = db.prepare(
      "SELECT id, title, body, created_at FROM notes WHERE id = ? AND user_id = ?"
    ).get(noteId, req.user.id);

    if (!note) {
      return res.status(404).json({
        success: false,
        error: "Note not found"
      });
    }

    res.json({ success: true, note });
  });

  app.use((req, res) => {
    res.status(404).json({ success: false, error: "Route not found" });
  });

  // Central error handler: never expose stack traces to clients.
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    console.error(err);
    res.status(500).json({
      success: false,
      error: "Internal server error"
    });
  });

  return app;
}

module.exports = { createApp };
