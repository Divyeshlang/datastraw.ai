import { expect, it, vi } from "vitest";
import { Journal, speechEnd, audibleFrame } from "../client/records";
import { resetDemo } from "../client/history";
import { defaults } from "../shared/settings";
import { snapshot, type TurnInfo } from "../shared/records";
import { OrderTools, samples } from "../server/tools/orders";
import { Support } from "../server/voice/support";
import { outcome } from "../server/voice/outcome";

const answer = {
  type: "speaking",
  text: "Here is your order.",
  id: 2,
  reply: true,
  settings: snapshot({ ...defaults, tone: "Formal", speed: 1.2 }),
} as const;
const customer = {
  type: "customer",
  text: "Mera order track karo",
  language: "Hinglish",
} as const;
const info: TurnInfo = {
  intent: "ORDER_STATUS",
  orderId: "ORD-103",
  outcome: "RESOLVED",
  summary: "Processing",
  actionCompleted: false,
};
it("times each response once from the end of input through scheduled playback", () => {
  const show = vi.fn();
  const journal = new Journal({ ...defaults, instructions: "private" }, show);
  journal.receive({ ...answer, reply: false });
  journal.playback(90);
  journal.played();
  journal.receive({ type: "partial", text: "Mera" });
  expect(show.mock.lastCall?.[0].partial).toBe("Mera");
  journal.receive(customer, speechEnd(100, 2, 2500, 2600));
  journal.receive({ type: "outcome", info });
  journal.receive(answer);
  journal.playback(3500);
  journal.playback(3800);
  journal.played();
  const call = journal.finish();
  expect(call.lines.map((l) => l.ms)).toEqual([undefined, undefined, 1400]);
  expect(call.record).toMatchObject({
    language: "Hinglish",
    customer_verified: true,
    voice_settings: { tone: "Formal", speed: 1.2, reply_length: "Short" },
  });
  expect(JSON.stringify(call)).not.toContain("private");
  expect(show.mock.lastCall?.[0].partial).toBe("");
});
it("includes trailing detection silence in reply time while ignoring low-level noise and stale audio", () => {
  expect(audibleFrame(new Int16Array(640).fill(90))).toBe(false);
  expect(audibleFrame(new Int16Array(640).fill(-800))).toBe(true);
  expect(speechEnd(720, 7.4, 8249, 8335, 7610)).toBe(7610);
  expect(speechEnd(720, 7.4, 8249, 8335, 1000)).toBe(8120);
});
it("falls back to end detection or final transcript when provider timestamps are unavailable", () => {
  expect(speechEnd(50, 990, 800, 900)).toBe(800);
  expect(speechEnd(undefined, undefined, undefined, 900)).toBe(900);
});
it("preserves incomplete speech and marks an interrupted answer unresolved on failure", () => {
  const j = new Journal(defaults, vi.fn());
  j.receive(customer);
  j.receive({ type: "outcome", info });
  j.receive(answer);
  j.playback(500);
  j.receive({ type: "partial", text: "wait" });
  const c = j.finish("Disconnected");
  expect(c.error).toBe("Disconnected");
  expect(c.lines.slice(-2).map((l) => l.interrupted)).toEqual([true, true]);
  expect(c.record.resolution_status).toBe("UNRESOLVED");
});
function setup() {
  const j = new Journal(defaults, vi.fn());
  const support = new Support(
    new OrderTools("test", (name) => j.receive({ type: "tool", name })),
  );
  async function ask(text: string, played = true) {
    j.receive({ ...customer, text });
    const result = await support.respond(
      text,
      "en",
      async () => "unknown",
      new AbortController().signal,
    );
    j.receive({ type: "outcome", info: outcome(support, result) });
    j.receive({ ...answer, text: result.text });
    j.playback(100);
    if (played) {
      j.played();
      result.played?.();
    } else j.interrupt();
  }
  return { j, ask };
}
it("logs a failed lookup without claiming verification", async () => {
  const { j, ask } = setup();
  await ask("track ORD-103 9999");
  expect(j.finish().record).toMatchObject({
    tools_used: ["get_order_details"],
    order_id: null,
    customer_verified: false,
    resolution_status: "UNRESOLVED",
  });
});
it("does not record a pending confirmation as a cancellation", async () => {
  const { j, ask } = setup();
  await ask("cancel ORD-103 1177");
  expect(j.finish().record).toMatchObject({
    customer_intent: "CANCEL_ORDER",
    customer_verified: true,
    resolution_status: "UNRESOLVED",
    tools_used: ["get_order_details"],
  });
});
it("retains a completed cancellation across interrupted playback and a status follow-up", async () => {
  const { j, ask } = setup();
  await ask("cancel ORD-103 1177");
  await ask("yes", false);
  await ask("what is my order status?");
  expect(j.finish().record).toMatchObject({
    customer_intent: "CANCEL_ORDER",
    order_id: "ORD-103",
    resolution_status: "RESOLVED",
    tools_used: ["get_order_details", "cancel_order"],
    call_summary: expect.stringContaining("cancelled"),
  });
});
it("captures handoff and sentiment without order verification", async () => {
  const { j, ask } = setup();
  await ask("I am upset. I want to speak to a human.", false);
  expect(j.finish().record).toMatchObject({
    customer_sentiment: "NEGATIVE",
    handed_off_to_human: true,
    customer_verified: false,
    order_id: null,
    resolution_status: "HANDED_OFF",
    tools_used: ["transfer_to_human"],
  });
});
it("lists only sample credentials for all six orders", () => {
  expect(samples).toEqual(
    ["4321", "8890", "1177", "5602", "7345", "2468"].map((phone, i) => ({
      id: "ORD-" + (101 + i),
      phone,
    })),
  );
});
it("restores demo orders while preserving preferences", () => {
  const data = new Map([["settings", "Formal"]]);
  const order = new OrderTools("test");
  order.get_order_details("ORD-103", "1177");
  order.asked("ORD-103");
  data.set("aura.cancelled", order.cancel_order("ORD-103", "yes")!.receipt);
  function lookup() {
    const fresh = new OrderTools("test");
    fresh.restore(data.get("aura.cancelled") ?? "");
    return fresh.get_order_details("ORD-103", "1177")?.status;
  }
  expect(lookup()).toBe("Cancelled");
  vi.stubGlobal("localStorage", { removeItem: (k: string) => data.delete(k) });
  try {
    resetDemo();
  } finally {
    vi.unstubAllGlobals();
  }
  expect(lookup()).toBe("Processing");
  expect(data.get("settings")).toBe("Formal");
});
