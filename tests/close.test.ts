import { once } from "node:events";
import { afterEach, expect, it, vi } from "vitest";
import WebSocket, { WebSocketServer } from "ws";
import { startCall } from "../client/audio/call";

afterEach(() => vi.unstubAllGlobals());

it("the browser closes normally after ended, saves once and stops the microphone", async () => {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string")
    throw Error("Missing loopback address");
  const track = { stop: vi.fn() };
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  vi.stubGlobal("location", {
    protocol: "http:",
    host: "127.0.0.1:" + address.port,
  });
  vi.stubGlobal("localStorage", { getItem: () => null });
  vi.stubGlobal("navigator", {
    mediaDevices: { getUserMedia: async () => stream },
  });
  vi.stubGlobal("WebSocket", WebSocket);
  vi.stubGlobal(
    "AudioContext",
    class {
      audioWorklet = { addModule: async () => {} };
      resume() {}
      close() {}
      createMediaStreamSource() {
        return { connect() {} };
      }
    },
  );
  vi.stubGlobal(
    "AudioWorkletNode",
    class {
      port = {};
      connect() {}
    },
  );
  const update = vi.fn(),
    complete = vi.fn();
  const connection = once(server, "connection");
  const hangUp = startCall(update, undefined, undefined, undefined, complete);
  try {
    const [peer] = (await connection) as [WebSocket];
    const closed = once(peer, "close");
    peer.send(JSON.stringify({ type: "ready" }));
    peer.send(JSON.stringify({ type: "ended" }));
    const [code, reason] = await closed;
    expect(code).toBe(1000);
    expect(reason.toString()).toBe("Call ended");
    hangUp();
    expect(track.stop).toHaveBeenCalledOnce();
    expect(complete).toHaveBeenCalledOnce();
    expect(update).toHaveBeenLastCalledWith("Call ended", undefined);
  } finally {
    hangUp();
    for (const socket of server.clients) socket.terminate();
    server.close();
  }
});
