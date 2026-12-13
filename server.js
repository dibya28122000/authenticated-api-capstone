require("dotenv").config();

const { createDatabase } = require("./db");
const { createApp } = require("./app");

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error("Set JWT_SECRET to a random secret of at least 32 characters.");
  process.exit(1);
}

const db = createDatabase();
const app = createApp({ db, jwtSecret: process.env.JWT_SECRET });
const port = Number(process.env.PORT) || 3000;

const server = app.listen(port, () => {
  console.log(`API server listening at http://localhost:${port}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
