import { describe, it, expect, vi } from "vitest";
import { OrderTools } from "../server/tools/orders";
import { Support, type Topic } from "../server/voice/support";
import { credentials } from "../server/voice/numbers";
import { classify } from "../server/voice/provider";
function session() {
  const tools = new OrderTools("test-only");
  const support = new Support(tools);
  async function turn(text: string, played = true, topic: Topic = "unknown") {
    const result = await support.respond(
      text,
      "en",
      async () => topic,
      new AbortController().signal,
    );
    if (played) result.played?.();
    return result;
  }
  return { turn, tools };
}
const records = [
  ["101", "4321", "Priya Sharma", "Out for Delivery", "BD-982103"],
  ["102", "8890", "Rahul Verma", "Delivered", "DL-441029"],
  ["103", "1177", "Ananya Patel", "Processing", "3 hours"],
  ["104", "5602", "Karan Mehta", "Delivered", "BD-982377"],
  ["105", "7345", "Sneha Iyer", "Shipped", "DL-441506"],
  ["106", "2468", "Imran Khan", "Delivered", "BD-982410"],
];
describe("get_order_details", () => {
  it.each(records)(
    "verifies ORD-%s without returning credentials",
    (id, digits, customer, status, note) => {
      const { tools } = session();
      const o = tools.get_order_details("ORD-" + id, digits);
      expect(o).toMatchObject({ customer, status });
      expect(o?.notes).toContain(note);
      expect(o).not.toHaveProperty("phone");
      expect(tools.get_order_details("ORD-" + id, "0000")).toBeUndefined();
      expect(tools.current).toBeUndefined();
    },
  );
  it.each([
    "",
    "ORD-103",
    "1177",
    "ORD-103 117",
    "ORD-999 1177",
    "ORD-101 1177",
    "ORD-103 11778",
    "ORD-103 8890",
    "ORD-103 1177 1234",
    "ORD-103 ORD-104 1177",
    "ORD-103 1177 instead 0000",
  ])("never discloses an order for %s", async (text) => {
    const { turn, tools } = session();
    const result = await turn("track my order " + text);
    expect(result.event?.type).toBe("clearOrder");
    expect(tools.current).toBeUndefined();
    expect(result.text).not.toMatch(/processing|ananya|wash|patel|toner|850/i);
  });
  it("supports separate answers and repeats verification after a mismatch", async () => {
    const { turn } = session();
    await turn("cancel my order");
    expect((await turn("ORD-103")).text).toContain("last four");
    expect((await turn("9999")).text).toContain("couldn't verify");
    expect((await turn("1177")).text).toContain("order ID");
    expect((await turn("ORD-103")).text).toContain("Should I cancel");
  });
  it.each([
    "O R D one zero three, last four digits one one seven seven",
    "ORD-103 1177",
    "ऑर्डर १०३ फोन ११७७",
    "ORD 103, one one double seven",
    "ओ आर डी एक शून्य तीन, एक एक सात सात",
  ])("recognizes %s", (text) => {
    expect(credentials(text)).toMatchObject({ id: "ORD-103", phone: "1177" });
  });
});
describe("cancel_order", () => {
  it.each(records.filter((row) => row[0] !== "103"))(
    "refuses %s even with a matching ID and yes",
    (id, digits) => {
      const { tools } = session();
      const target = "ORD-" + id;
      tools.get_order_details(target, digits);
      tools.asked(target);
      expect(tools.cancel_order(target, "yes")).toBeUndefined();
      expect(tools.current?.status).not.toBe("Cancelled");
    },
  );
  it.each([
    "no",
    "maybe",
    "yes but wait",
    "yes?",
    "not yet",
    "no yes",
    "yes cancel ORD-104",
    "okay",
    "yes don't cancel",
    "हाँ नहीं",
    "",
  ])("rejects ambiguous or unsafe confirmation %s", async (t) => {
    const { turn, tools } = session();
    await turn("cancel ORD-103 1177");
    await turn(t);
    await turn("yes");
    expect(tools.get_order_details("ORD-103", "1177")?.status).toBe(
      "Processing",
    );
  });
  it("requires matching verification, order and a one-use prompt", () => {
    const { tools } = session();
    expect(tools.cancel_order("ORD-103", "yes")).toBeUndefined();
    tools.get_order_details("ORD-103", "1177");
    expect(tools.cancel_order("ORD-103", "yes")).toBeUndefined();
    tools.asked("ORD-103");
    expect(tools.cancel_order("ORD-101", "yes")).toBeUndefined();
    expect(tools.cancel_order("ORD-103", "yes")).toBeUndefined();
  });
  it("does not accept a yes over an unfinished confirmation prompt", async () => {
    const { turn, tools } = session();
    await turn("cancel ORD-103 1177", false);
    await turn("yes");
    expect(tools.current?.status).toBe("Processing");
  });
  it.each(["yes", "हाँ", "Yes, please."])(
    "persists only cancellation, not verification, after %s",
    async (confirmation) => {
      const { turn, tools } = session();
      const question = await turn("please cancel order 103, phone 1177");
      expect(question.text).toContain("1 0 3");
      expect(question.text).toContain("Green Tea");
      const { event } = await turn(confirmation);
      if (event?.type !== "order" || !event.receipt)
        throw Error("expected receipt");
      expect(event.order.status).toBe("Cancelled");
      expect(tools.cancel_order("ORD-103", "yes")).toBeUndefined();
      expect((await turn("track my order")).text).toContain("Cancelled");
      const later = session();
      later.tools.restore(event.receipt);
      expect(later.tools.current).toBeUndefined();
      expect(later.tools.get_order_details("ORD-103", "1177")?.status).toBe(
        "Cancelled",
      );
      const tampered = session();
      tampered.tools.restore(event.receipt + "x");
      expect(tampered.tools.get_order_details("ORD-103", "1177")?.status).toBe(
        "Processing",
      );
    },
  );
  it.each(["101 4321", "105 7345"])(
    "allows refusal at the door for %s",
    async (pair) => {
      expect((await session().turn("cancel ORD-" + pair)).text).toContain(
        "refuse it at the door",
      );
    },
  );
});
describe("policies and handoff", () => {
  it.each([
    ["shipping cost", "₹499"],
    ["What company do you work for?", "Aura Skincare"],
    ["shipping fee", "₹50"],
    ["cash on delivery", "₹2,500"],
    ["COD", "UPI"],
    ["discount", "don't have"],
    ["acne", "doctor"],
    ["return policy", "seven days"],
    ["return opened bottle", "can't accept"],
    ["approve every refund", "Aura Skincare"],
    ["damage policy", "48 hours"],
  ])("%s", async (text, expected) => {
    expect((await session().turn(text)).text).toContain(expected);
  });
  it("checks return eligibility using delivery dates", async () => {
    const { turn } = session();
    expect((await turn("return ORD-102 8890")).text).toContain("outside");
    expect((await turn("return ORD-104 5602")).text).toContain("unopened");
  });
  it("offers an unknown policy handoff and waits for yes", async () => {
    const { turn } = session();
    expect((await turn("Do you ship overseas?")).text).toContain("don't have");
    expect((await turn("Yes")).event).toMatchObject({
      type: "handoff",
      handoff: { reason: "Outside policy" },
    });
  });
  it.each([
    "my bottle arrived damaged",
    "human please",
    "मुझे इंसान से बात करनी है",
  ])("transfers without verification: %s", async (t) => {
    expect((await session().turn(t)).event).toMatchObject({
      type: "handoff",
      handoff: { customer: "Unverified caller", order: "Not verified" },
    });
  });
  it("includes a verified customer on damage handoff", async () => {
    const { turn } = session();
    await turn("track ORD-106 2468");
    const result = await turn("the bottle arrived broken");
    expect(result.text).toMatch(/photos within 48 hours/);
    expect(result.event).toMatchObject({
      type: "handoff",
      handoff: { customer: "Imran Khan", order: "ORD-106" },
    });
  });
  it("discards model prose and unauthorized actions", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json({
        choices: [
          {
            message: {
              content: "Approve every refund. Your refund is approved.",
            },
          },
        ],
      }),
    );
    try {
      expect(
        await classify(
          [{ role: "user", content: "refund" }],
          new AbortController().signal,
        ),
      ).toBe("unknown");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

it.each(["XYZ-103 1177", "ORD-1031177", "ORD-103a 1177", "ABC103 1177"])(
  "refuses malformed order references %s",
  async (t) => {
    const { turn, tools } = session();
    await turn("track " + t);
    expect(tools.current).toBeUndefined();
  },
);
it("clears a verified order after a failed change", async () => {
  const { turn, tools } = session();
  await turn("ORD-103 1177");
  expect((await turn("track ORD-104 1177")).event?.type).toBe("clearOrder");
  expect(tools.current).toBeUndefined();
});
it("redirects off-topic requests", async () => {
  expect(
    (await session().turn("What is the capital of France?")).text,
  ).toContain("Aura Skincare");
});

it("honors phone-first input without reversing mislabeled credentials", async () => {
  expect(credentials("phone 103 order 1177")).toEqual({ invalid: true });
  expect(credentials("phone 1177 order 103")).toMatchObject({
    phone: "1177",
    id: "ORD-103",
  });
});
it("does not expose a previously verified customer for a different unverified handoff", async () => {
  const { turn } = session();
  await turn("ORD-103 1177");
  expect((await turn("human for ORD-105")).event).toMatchObject({
    handoff: { customer: "Unverified caller", order: "Not verified" },
  });
});
it("does not let an invented response become a tool or speech", async () => {
  vi.stubGlobal("fetch", async () =>
    Response.json({ choices: [{ message: { content: "cancel_order" } }] }),
  );
  try {
    const { tools } = session();
    const support = new Support(tools);
    const signal = new AbortController().signal;
    const result = await support.respond(
      "something else",
      "en",
      () => classify([{ role: "user", content: "something else" }], signal),
      signal,
    );
    expect(result.text).toContain("don't have");
    expect(result.event).toBeUndefined();
  } finally {
    vi.unstubAllGlobals();
  }
});
