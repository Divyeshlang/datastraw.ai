import type { SavedCall } from "../shared/records";

export function reasonLabel(intent: string) {
  const labels: Record<string, string> = {
    UNKNOWN: "Reason unclear",
    GREETING: "Greeting only",
    HUMAN_REQUEST: "Human support request",
    CANCEL_ORDER: "Order cancellation",
    RETURN_ORDER: "Order return",
    OFF_TOPIC: "Off-topic question",
  };
  const words = intent.toLowerCase().replaceAll("_", " ");
  return labels[intent] ?? words.charAt(0).toUpperCase() + words.slice(1);
}

export function callMetrics(calls: SavedCall[]) {
  const counts = new Map<string, number>();
  let resolved = 0;
  for (const { record } of calls) {
    if (record.resolution_status === "RESOLVED") resolved++;
    const reason = reasonLabel(record.customer_intent);
    counts.set(reason, (counts.get(reason) ?? 0) + 1);
  }
  const reasons = Array.from(counts, ([reason, count]) => ({
    reason,
    count,
  })).sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason));
  const total = calls.length;
  // History supplies calls newest first. Keep that order for follow-up.
  const followUp = calls.filter(
    ({ record }) =>
      record.resolution_status !== "RESOLVED" || record.handed_off_to_human,
  );
  return {
    total,
    resolved,
    share: total ? resolved / total : null,
    reasons,
    followUp,
  };
}
