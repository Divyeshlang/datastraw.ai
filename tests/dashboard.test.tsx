import { it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Dashboard } from "../client/Dashboard";
import { callMetrics } from "../client/callMetrics";
import { Journal } from "../client/records";
import { defaults } from "../shared/settings";
import type { CallRecord } from "../shared/records";

function example(intent: string, status: CallRecord["resolution_status"]) {
  const c = new Journal(defaults, vi.fn()).finish();
  c.record.customer_intent = intent;
  c.record.resolution_status = status;
  c.record.handed_off_to_human = status === "HANDED_OFF";
  return c;
}
const resolved = example("ORDER_STATUS", "RESOLVED");
const pending = example("ORDER_STATUS", "UNRESOLVED");
const transfer = example("HUMAN_REQUEST", "HANDED_OFF");
const calls = [pending, transfer, resolved];
it("distinguishes no data from zero resolved", () => {
  expect(callMetrics([])).toEqual({
    total: 0,
    resolved: 0,
    share: null,
    reasons: [],
    followUp: [],
  });
  expect(callMetrics([pending])).toMatchObject({ share: 0 });
  expect(callMetrics([resolved])).toMatchObject({ share: 1, followUp: [] });
});
it("includes human handoffs and unresolved calls exactly once in history order", () => {
  expect(callMetrics(calls)).toMatchObject({
    total: 3,
    resolved: 1,
    share: 1 / 3,
    followUp: [pending, transfer],
  });
});
it("keeps an interrupted transfer visible", () => {
  const interrupted = example("DAMAGED_ITEM", "UNRESOLVED");
  interrupted.record.handed_off_to_human = true;
  expect(callMetrics([interrupted]).followUp).toEqual([interrupted]);
});
it("ranks one reason per call and breaks ties alphabetically", () => {
  expect(
    callMetrics([...calls, example("CANCEL_ORDER", "RESOLVED")]).reasons,
  ).toEqual([
    { reason: "Order status", count: 2 },
    { reason: "Human support request", count: 1 },
    { reason: "Order cancellation", count: 1 },
  ]);
});
it("renders the rounded percentage, both follow-up labels and only follow-up call IDs", () => {
  const html = renderToStaticMarkup(
    <Dashboard calls={calls} open={vi.fn()} loading={false} warning="" />,
  );
  for (const value of [
    "33.3%",
    "Human handoff",
    "Unresolved",
    pending.record.call_id,
    transfer.record.call_id,
  ])
    expect(html).toContain(value);
  expect(html).not.toContain(resolved.record.call_id);
});
it("avoids misleading zero totals when history is loading or inaccessible", () => {
  for (const loading of [true, false]) {
    const html = renderToStaticMarkup(
      <Dashboard
        calls={[]}
        open={vi.fn()}
        loading={loading}
        warning={loading ? "" : "Storage blocked"}
      />,
    );
    expect(html).toContain(
      loading ? "Loading call history" : "Storage blocked",
    );
    expect(html).not.toContain("Calls handled");
  }
});
