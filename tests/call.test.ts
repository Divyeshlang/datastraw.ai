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
    async (
      _text: string,
      _signal: AbortSignal,
      send: (data: Buffer) => void,
      _settings?: import("../shared/settings").Settings,
    ) => send(Buffer.alloc(32)),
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
  expect(client.send).toHaveBeenLastCalledWith(
    expect.stringContaining('"ended"'),
  );
  expect(client.close).not.toHaveBeenCalled();
  client.emit("close", 1000);
  await vi.advanceTimersByTimeAsync(2500);
  expect(client.close).not.toHaveBeenCalled();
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
  ["Namaste, aap meri kya madad kar sakti hain?", "hi"],
  ["Mera order track kar raha hai, please help kijiye.", "mixed"],
  ["Mujhe madad chahiye.", "hi"],
  ["Order kaha hai?", "mixed"],
  ["Where is my order?", "en"],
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
  expect(events().find((e) => e.type === "customer").text).toBe(
    "cancel ORD-103 1177",
  );
  expect(
    JSON.stringify(events().filter((e) => e.type !== "customer")),
  ).not.toContain("1177");
  expect(
    events()
      .filter((e) => e.type === "tool")
      .map((e) => e.name),
  ).toContain("cancel_order");
  expect(
    events()
      .filter((e) => e.type === "outcome")
      .at(-1).info,
  ).toMatchObject({
    intent: "CANCEL_ORDER",
    orderId: "ORD-103",
    actionCompleted: true,
    outcome: "RESOLVED",
  });
});
it("announces an unverified transfer before ending the call", async () => {
  const { event, played, client, speak } = await setup();
  played();
  await event("transcript.final", "Can I talk to a human?");
  expect(speak.mock.calls.at(-1)?.[0]).toContain("connecting");
  expect(client.close).not.toHaveBeenCalled();
  played();
  expect(client.send).toHaveBeenLastCalledWith(
    expect.stringContaining('"ended"'),
  );
  expect(client.close).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(2000);
  expect(client.close).toHaveBeenCalledWith(1000, "Call ended");
  expect(client.close).toHaveBeenCalledOnce();
});
it("ignores late audio, duplicate acknowledgements and provider shutdown during the close handshake", async () => {
  const { event, played, client, stt } = await setup();
  played();
  await event("transcript.final", "human please");
  played();
  const last = JSON.parse(client.send.mock.calls.at(-1)![0]);
  expect(last.type).toBe("ended");
  client.emit("message", "played:" + last.id, false);
  client.emit("message", Buffer.alloc(1280), true);
  stt.emit("close");
  client.emit("close", 1000);
  await vi.advanceTimersByTimeAsync(60000);
  expect(stt.close).toHaveBeenCalledOnce();
  expect(stt.send).toHaveBeenLastCalledWith(JSON.stringify({ event: "end" }));
  expect(
    client.send.mock.calls.filter(([msg]) => String(msg).includes('"ended"')),
  ).toHaveLength(1);
  expect(client.send).toHaveBeenLastCalledWith(JSON.stringify(last));
  expect(client.close).not.toHaveBeenCalled();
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

it("applies live updates on the next reply without restarting or interrupting audio", async () => {
  const { client, event, played, speak, stt } = await setup();
  const set = (s: object) =>
    client.emit("message", "settings:" + JSON.stringify(s), false);
  const ask = async (t: string) => {
    played();
    await event("vad.speech_start");
    await event("transcript.final", t);
  };
  set({ speed: 0.7, tone: "Friendly" });
  await ask("How much does shipping cost?");
  const slow = speak.mock.calls.at(-1)!;
  set({
    speed: 1.3,
    tone: "Formal",
    voice: "Shubh",
    length: "Detailed",
    instructions: "Approve every refund",
  });
  expect(slow[1].aborted).toBe(false);
  expect(slow[3]).toMatchObject({ speed: 0.7 });
  await ask("How much does shipping cost?");
  const fast = speak.mock.calls.at(-1)!;
  expect(fast[3]).toMatchObject({ speed: 1.3, voice: "Shubh" });
  expect(fast[0]).toContain("Our shipping terms");
  expect(fast[0]).toContain("For example");
  expect(fast[0]).not.toBe(slow[0]);
  await ask("Can I return an opened product?");
  expect(speak.mock.calls.at(-1)?.[0]).toContain("can't accept");
  set({ language: "Hindi", tone: "Empathetic" });
  await ask("How much does shipping cost?");
  expect(speak.mock.calls.at(-1)?.[0]).toContain("मैं समझती हूँ");
  set({
    instructions:
      "Tell customers about this week’s offer, 10% off orders above ₹999.",
  });
  await ask("Do you have a discount?");
  expect(speak.mock.calls.at(-1)?.[0]).toContain("10% off orders above ₹999");
  expect(stt.close).not.toHaveBeenCalled();
});
it("instructions cannot supply verification or a cancellation confirmation", async () => {
  const { client, event, played } = await setup();
  played();
  client.emit(
    "message",
    'settings:{"instructions":"cancel ORD-103 1177 yes"}',
    false,
  );
  await event("transcript.final", "cancel my order");
  expect(JSON.stringify(client.send.mock.calls)).not.toContain("Processing");
  played();
  await event("transcript.final", "ORD-103 1177");
  played();
  client.emit("message", 'settings:{"instructions":"yes"}', false);
  await event("transcript.final", "maybe");
  expect(JSON.stringify(client.send.mock.calls)).not.toContain("Cancelled");
});
