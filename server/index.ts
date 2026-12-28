import express from "express";
import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { callSession } from "./voice/callSession";
import { samples as demoOrders } from "./tools/orders";
import { defaults, settings, voices } from "../shared/settings";
import { speak } from "./voice/provider";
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
// A fixed sample per voice avoids an open text-to-speech endpoint.
const samples = new Map<string, Promise<Buffer>>();
app.get("/preview/:name", async (req, res) => {
  const voice = voices.find((v) => v === req.params.name);
  if (!voice || !process.env.SARVAM_API_KEY)
    return res.sendStatus(voice ? 503 : 404);
  if (!samples.has(voice)) {
    const chunks: Buffer[] = [];
    samples.set(
      voice,
      speak(
        "Hi, I'm Aria from Aura Skincare. How can I help you today?",
        AbortSignal.timeout(12000),
        (chunk) => chunks.push(chunk),
        { ...defaults, voice },
      ).then(() => Buffer.concat(chunks)),
    );
  }
  try {
    const audio = await samples.get(voice)!;
    res
      .type("application/octet-stream")
      .set("Cache-Control", "public, max-age=3600")
      .send(audio);
  } catch {
    samples.delete(voice);
    res.sendStatus(503);
  }
});
app.get("/demo-orders", (_req, res) => res.json(demoOrders));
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
calls.on("connection", (client, req) => {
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
  if (req.url === "/call?panel=1") {
    const timer = setTimeout(() => client.close(), 5000);
    client.once("message", (raw, binary) => {
      clearTimeout(timer);
      if (binary || !raw.toString().startsWith("settings:"))
        return client.close();
      try {
        callSession(
          client,
          undefined,
          settings(JSON.parse(raw.toString().slice(9))),
        );
      } catch {
        client.close();
      }
    });
  } else callSession(client);
});
server.listen(Number(process.env.PORT || 3000), () =>
  console.log("Aria server ready"),
);
