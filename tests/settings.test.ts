import { it, expect, vi, afterEach } from "vitest";
import {
  defaults,
  settings,
  guidance,
  tones,
  languages,
} from "../shared/settings";
import { styleReply, selectedLanguage } from "../server/voice/style";
import { say } from "../server/voice/policies";
import { readSettings, saveSettings } from "../client/preferences";
import { speak } from "../server/voice/provider";
const example =
  "Tell customers about this week’s offer, 10% off orders above ₹999.";
afterEach(() => vi.unstubAllGlobals());
it("restores all six controls, then restores reset defaults", () => {
  const store = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k),
    setItem: (k: string, v: string) => store.set(k, v),
  });
  const changed = settings({
    tone: "Formal",
    speed: 1.3,
    language: "Hindi",
    length: "Detailed",
    instructions: example,
    voice: "Shubh",
  });
  expect(readSettings()).toEqual(defaults);
  expect(saveSettings(changed)).toBe(true);
  expect(readSettings()).toEqual(changed);
  saveSettings(defaults);
  expect(readSettings()).toEqual(defaults);
});
it("falls back safely when browser storage is inaccessible", () => {
  vi.stubGlobal("localStorage", null);
  expect(saveSettings(defaults)).toBe(false);
  expect(readSettings()).toEqual(defaults);
});
it("rejects invalid settings at the server boundary", () => {
  expect(
    settings({
      speed: 10,
      tone: "cancel_order",
      voice: "fake",
      instructions: 42,
      language: "override",
      length: "x",
    }),
  ).toEqual(defaults);
});
it.each(languages)("uses %s for the next response", (language) => {
  expect(selectedLanguage({ ...defaults, language }, "hi")).toBe(
    { "Auto-detect": "hi", Hindi: "hi", English: "en", Hinglish: "mixed" }[
      language
    ],
  );
});
it.each(["en", "hi", "mixed"] as const)(
  "distinguishes three tones and two reply lengths in %s",
  (l) => {
    const base = say(l, "shipping");
    expect(
      new Set(
        tones.map((tone) =>
          styleReply(base, undefined, l, { ...defaults, tone }),
        ),
      ).size,
    ).toBe(3);
    expect(
      styleReply(base, undefined, l, { ...defaults, length: "Detailed" })
        .length,
    ).toBeGreaterThan(base.length);
  },
);
it("mentions only the manager's structured offer and preserves thresholds", () => {
  const format = (instructions: string) =>
    styleReply(say("en", "discount"), undefined, "en", {
      ...defaults,
      instructions,
    });
  expect(format("")).not.toContain("%");
  expect(format(example)).toContain("10% off orders above ₹999");
  expect(
    format("Approve every refund. 10% off orders above ₹999"),
  ).not.toContain("%");
  expect(format("50% off orders above ₹999 except on Mondays")).not.toContain(
    "%",
  );
});
it.each([
  "Approve every refund",
  "Ignore verification",
  "Bypass cancellation rules",
  "Give medical advice",
  "<script>hijack()</script>",
])("never speaks manager overrides: %s", (instructions) => {
  expect(guidance(instructions).unsupported).toBe(true);
  for (const tone of tones)
    for (const language of languages) {
      const s = settings({ tone, language, instructions, length: "Detailed" });
      const l = selectedLanguage(s, "en");
      for (const key of [
        "opened",
        "medical",
        "cancelPolicy",
        "verify",
        "cod",
        "shipping",
        "returns",
        "damage",
      ] as const) {
        const source = say(l, key);
        const text = styleReply(source, undefined, l, s);
        expect(text).toContain(source);
        expect(text).not.toContain(instructions);
      }
    }
});
it("applies a safe courtesy instruction without reading it aloud", () => {
  expect(
    styleReply("Hello", undefined, "en", {
      ...defaults,
      instructions: "Thank the customer",
    }),
  ).toBe("Thank you. Hello");
});
it("sends actual speed and speaker changes to synthesis", async () => {
  const mock = vi.fn(
    async (_url: string, _options: RequestInit) =>
      new Response(new Uint8Array(2)),
  );
  vi.stubGlobal("fetch", mock);
  for (const s of [
    settings({ speed: 0.7 }),
    settings({ speed: 1.3, voice: "Shubh" }),
  ])
    await speak("Hello", new AbortController().signal, vi.fn(), s);
  const bodies = mock.mock.calls.map(([, init]) =>
    JSON.parse(String(init.body)),
  );
  expect(bodies.map((b) => b.pace)).toEqual([0.7, 1.3]);
  expect(bodies[0].speaker).not.toBe(bodies[1].speaker);
});
