import { EventEmitter } from "node:events";
import { it, expect, vi, afterEach } from "vitest";
import type WebSocket from "ws";
import { callSession } from "../server/voice/callSession";
import { language, prompts } from "../server/voice/turns";
class Socket extends EventEmitter {
  readyState = 1;
  send = vi.fn();
  close = vi.fn();
}
async function setup() {
  vi.useFakeTimers();
  const client = new Socket(),
    stt = new Socket();
  const classify = vi.fn(async () => "greeting" as const);
  const speak = vi.fn(
    async (_text: string, _signal: AbortSignal, send: (data: Buffer) => void) =>
      send(Buffer.alloc(32)),
  );
  callSession(client as unknown as WebSocket, {
    recognize: () => stt as unknown as WebSocket,
    speak,
    classify,
  });
  async function event(event: string, text?: string) {
    stt.emit("message", JSON.stringify({ event, text }));
    await vi.advanceTimersByTimeAsync(0);
  }
  function played() {
    const messages = client.send.mock.calls
      .map(([m]) => m)
      .filter((m) => typeof m === "string")
      .map((m) => JSON.parse(m));
    const last = messages.at(-1);
    expect(last.type).toBe("drain");
    client.emit("message", "played:" + last.id, false);
  }
  await event("session.begin");
  return { event, played, client, stt, classify, speak };
}
afterEach(() => vi.useRealTimers());
it("checks in once and disconnects only after goodbye playback", async () => {
  const { played, speak, client } = await setup();
  await vi.advanceTimersByTimeAsync(9000);
  expect(speak).toHaveBeenCalledTimes(1);
  played();
  await vi.advanceTimersByTimeAsync(8000);
  expect(speak.mock.calls[1][0]).toBe(prompts.en[0]);
  played();
  await vi.advanceTimersByTimeAsync(8000);
  expect(speak.mock.calls[2][0]).toBe(prompts.en[1]);
  expect(client.close).not.toHaveBeenCalled();
  played();
  expect(client.close).toHaveBeenCalledOnce();
});
it("interrupts playback and ignores stale acknowledgements", async () => {
  const { client, speak, event } = await setup();
  await event("vad.speech_start");
  expect(speak.mock.calls[0][1].aborted).toBe(true);
  client.emit("message", "played:1", false);
  await vi.advanceTimersByTimeAsync(8100);
  expect(speak).toHaveBeenCalledTimes(1);
  await event("transcript.final", "Hi");
  expect(speak).toHaveBeenCalledTimes(2);
});
it("does not interrupt on partial transcripts alone", async () => {
  const { event, speak } = await setup();
  await event("transcript.partial", "noise");
  expect(speak.mock.calls[0][1].aborted).toBe(false);
});
it("restarts the check-in after a new Hindi turn", async () => {
  const { event, played, speak } = await setup();
  played();
  await vi.advanceTimersByTimeAsync(8000);
  played();
  await event("vad.speech_start");
  await event("transcript.final", "नमस्ते");
  played();
  await vi.advanceTimersByTimeAsync(8000);
  expect(speak.mock.calls.at(-1)?.[0]).toBe(prompts.hi[0]);
});
it.each([
  ["hello", "en"],
  ["नमस्ते", "hi"],
  ["मेरा order", "mixed"],
])("selects silence prompts for %s", (text, expected) =>
  expect(language(text)).toBe(expected),
);
it("reports service errors and closes the connection", async () => {
  const { event, client } = await setup();
  await event("error");
  expect(client.send).toHaveBeenLastCalledWith(
    expect.stringContaining("unavailable"),
  );
  expect(client.close).toHaveBeenCalledOnce();
});
it("bounds the wait for a missing final transcript", async () => {
  const { event, client } = await setup();
  await event("vad.speech_end");
  await vi.advanceTimersByTimeAsync(8000);
  expect(client.send).toHaveBeenLastCalledWith(
    expect.stringContaining("timed out"),
  );
});

import { conversation } from "../server/voice/provider";
it("keeps the model history user-first after greetings and interruptions", () => {
  expect(
    conversation([
      { role: "assistant", content: "Welcome" },
      { role: "user", content: "Hello" },
      { role: "user", content: "Who are you?" },
    ]),
  ).toEqual([{ role: "user", content: "Hello Who are you?" }]);
});

it.each([
  ["मेरा ऑर्डर ट्रैक करना है", "mixed"],
  ["What company do you work for?", "en"],
  ["वॉट कंपनी डू यू वर्क फॉर", "en"],
  ["आप मेरी क्या मदद कर सकती हैं?", "hi"],
])("handles code-mixed recognition of %s", (text, expected) => {
  expect(language(text, "hi-IN")).toBe(expected);
});

it("preserves Aura Skincare's brand name in Hindi speech", async () => {
  const { speak } = await import("../server/voice/provider");
  const fetchMock = vi.fn(
    async (_url: string, _init: RequestInit) => new Response(new Uint8Array(4)),
  );
  vi.stubGlobal("fetch", fetchMock);
  try {
    await speak("मैं आभा स्किनकेयर से हूँ।", new AbortController().signal, vi.fn());
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body)).text).toBe(
      "मैं ऑरा स्किनकेयर से हूँ।",
    );
  } finally {
    vi.unstubAllGlobals();
  }
});

it("binds cancellation to completed playback and the next clear answer", async () => {
  const { event, client, played } = await setup();
  played();
  const ask = async (text: string) => {
    await event("vad.speech_start");
    await event("transcript.final", text);
  };
  const events = () =>
    client.send.mock.calls
      .map(([msg]) => msg)
      .filter((m) => typeof m === "string")
      .map((m) => JSON.parse(m));
  await ask("cancel ORD-103 1177");
  await ask("yes");
  expect(events().some((e) => e.receipt)).toBe(false);
  await ask("cancel my order");
  played();
  await ask("yes");
  expect(events().filter((e) => e.receipt)).toHaveLength(1);
  expect(
    events()
      .filter((e) => e.type === "order")
      .at(-1).order.status,
  ).toBe("Cancelled");
  expect(JSON.stringify(events())).not.toContain("1177");
});
it("announces an unverified transfer before ending the call", async () => {
  const { event, played, client, speak } = await setup();
  played();
  await event("transcript.final", "Can I talk to a human?");
  expect(speak.mock.calls.at(-1)?.[0]).toContain("connecting");
  expect(client.close).not.toHaveBeenCalled();
  played();
  expect(client.close).toHaveBeenCalledOnce();
});
it("expires a cancellation question after the silence check-in", async () => {
  const { event, played, client } = await setup();
  played();
  await event("transcript.final", "cancel ORD-103 1177");
  played();
  await vi.advanceTimersByTimeAsync(8000);
  played();
  await event("transcript.final", "yes");
  expect(JSON.stringify(client.send.mock.calls)).not.toContain("Cancelled");
});
