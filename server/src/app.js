import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import cors from "cors";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";
import { routes } from "./routes/index.js";

export function createApp() {
  const app = express();
  const server = createServer(app);

  // Allowed frontend origins
  const allowedOrigins = [
    process.env.FRONTEND_URL,
    "http://localhost:5173",
  ].filter(Boolean);

  // Express CORS configuration
  app.use(
    cors({
      origin: allowedOrigins,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "x-key"],
    }),
  );

  // Socket.IO CORS configuration
  const io = new Server(server, {
    cors: {
      origin: allowedOrigins,
      methods: ["GET", "POST"],
      allowedHeaders: ["Content-Type", "x-key"],
    },
  });

  app.set("trust proxy", 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          upgradeInsecureRequests: null,
        },
      },
    }),
  );

  app.use(express.json({ limit: "10kb" }));

  app.use(express.static(fileURLToPath(new URL("../public", import.meta.url))));

  app.use(
    "/api",
    rateLimit({
      windowMs: 900000,
      limit: 100,
      skipSuccessfulRequests: true,
      requestWasSuccessful: (_req, res) => res.statusCode !== 401,
    }),
  );

  app.use(
    "/api",
    routes(() => io.emit("changed")),
  );

  app.use((error, _req, res, _next) => {
    res.status(error.status ?? 409).json({
      error: error.message,
    });
  });

  server.on("close", () => io.close());

  return server;
}
