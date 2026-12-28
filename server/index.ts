import express from "express";
import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { callSession } from "./voice/callSession";
if (!process.env.SARVAM_API_KEY && process.loadEnvFile) {
  try {
    process.loadEnvFile();
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
}
const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.set(
    "Content-Security-Policy",
    "default-src 'self'; frame-ancestors 'none'; object-src 'none'; style-src 'self' 'unsafe-inline'; connect-src 'self' wss:",
  );
  res.set("Permissions-Policy", "microphone=(self), camera=()");
  next();
});
app.use(express.static("dist"));
const server = createServer(app);
const calls = new WebSocketServer({
  server,
  path: "/call",
  maxPayload: 4096,
  verifyClient: ({
    origin,
    req,
  }: {
    origin: string;
    req: import("node:http").IncomingMessage;
  }) =>
    origin === "https://" + req.headers.host ||
    origin === "http://" + req.headers.host,
});
calls.on("connection", (client) => {
  client.on("error", () => client.terminate());
  const message = !process.env.SARVAM_API_KEY
    ? "Voice service isn’t configured. Set SARVAM_API_KEY on the server and restart."
    : calls.clients.size > 3
      ? "All call slots are busy. Please try again shortly."
      : null;
  if (message) {
    client.send(JSON.stringify({ type: "error", message }));
    client.close();
    return;
  }
  callSession(client);
});
server.listen(Number(process.env.PORT || 3000), () =>
  console.log("Aria server ready"),
);
