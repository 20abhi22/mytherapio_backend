const express = require("express");
const cors = require("cors");

const uploadroute = require("./routes/uploadimagerouter");
const usersroute = require("./routes/users");
const mastersroute = require("./routes/masters");
const authroute = require("./routes/auth");
const notificationroute = require("./routes/notification");
const adminDocumentsRoute = require("./routes/uploadadminimage");
const db = require("./database/mysqldatabase");

// ─── App Setup ────────────────────────────────────────────────────────────────

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Shutdown State ───────────────────────────────────────────────────────────

let isShuttingDown = false;

// ─── Middlewares ──────────────────────────────────────────────────────────────

// Block new requests during shutdown
app.use((req, res, next) => {
  if (isShuttingDown) {
    res.set("Connection", "close");
    return res.status(503).json({
      status: "error",
      message: "Server is shutting down. Please try again shortly.",
    });
  }
  return next();
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(
  cors({
    origin: "*",
    methods: "GET,HEAD,PUT,PATCH,POST,DELETE",
    preflightContinue: false,
    optionsSuccessStatus: 204,
  })
);

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use("/mytherapyio/users", usersroute);
app.use("/mytherapyio/masters", mastersroute);
app.use("/mytherapyio/auth", authroute);
app.use("/mytherapyio/uploadfile", uploadroute);
app.use("/mytherapyio/notification", notificationroute);
app.use("/mytherapyio/admin", adminDocumentsRoute);
app.use("/mytherapyio/uploads/static", express.static("uploads/static"));
app.use("/mytherapyio/uploads/admin_docs", express.static("uploads/admin_docs"));

// ─── Start Server ─────────────────────────────────────────────────────────────

const server = app.listen(PORT, () => {
  console.log(`Server started on PORT ${PORT}`);
});

// ─── Graceful Shutdown ────────────────────────────────────────────────────────

const shutdown = (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`[Shutdown] Signal received: ${signal}`);

  // server.close() does two things:
  // 1. Stops accepting new connections
  // 2. Waits for all active requests to finish — then fires callback
  server.close(() => {
    console.log("[Shutdown] All requests finished. Closing DB...");

    db.end(() => {
      console.log("[Shutdown] Database closed. Exiting.");
      process.exit(0);
    });
  });

  // Safety net — force exit if something hangs
  setTimeout(() => {
    console.error("[Shutdown] Forced exit after timeout");
    process.exit(1);
  }, 30_000);
};

// ─── Process Signal Handlers ──────────────────────────────────────────────────

process.on("SIGTERM", () => shutdown("SIGTERM")); // systemctl stop/restart
process.on("SIGINT", () => shutdown("SIGINT"));  // Ctrl+C

process.on("uncaughtException", (err) => {
  console.error("[Fatal] Uncaught Exception:", err);
  shutdown("uncaughtException");
});

process.on("unhandledRejection", (reason) => {
  console.error("[Fatal] Unhandled Rejection:", reason);
  shutdown("unhandledRejection");
});