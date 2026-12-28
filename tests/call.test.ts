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
  const answer = vi.fn(async () => "Hello");
  const speak = vi.fn(
    async (_text: string, _signal: AbortSignal, send: (data: Buffer) => void) =>
      send(Buffer.alloc(32)),
  );
  callSession(client as unknown as WebSocket, {
    recognize: () => stt as unknown as WebSocket,
    speak,
    answer,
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
  return { event, played, client, stt, answer, speak };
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

it("uses the dialogue model and never returns hidden reasoning as speech", async () => {
  const { answer } = await import("../server/voice/provider");
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({
      choices: [{ message: { content: "", reasoning_content: "hidden" } }],
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  try {
    await expect(
      answer(
        [{ role: "user", content: "Hello" }],
        new AbortController().signal,
      ),
    ).rejects.toThrow("Empty reply");
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body)).model).toBe(
      "sarvam-105b-conversations",
    );
  } finally {
    vi.unstubAllGlobals();
  }
});

it("switches the reply instruction back to English after a Hindi turn", async () => {
  const { answer } = await import("../server/voice/provider");
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ choices: [{ message: { content: "नमस्ते" } }] }),
  );
  vi.stubGlobal("fetch", fetchMock);
  try {
    const result = await answer(
      [
        { role: "user", content: "नमस्ते" },
        { role: "assistant", content: "नमस्ते" },
        { role: "user", content: "Can you help me?" },
      ],
      new AbortController().signal,
    );
    expect(
      JSON.parse(String(fetchMock.mock.calls[0][1].body)).messages[0].content,
    ).toContain("Speak only English");
    expect(result).not.toContain("नमस्ते");
  } finally {
    vi.unstubAllGlobals();
  }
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
