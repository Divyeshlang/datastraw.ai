import type { TurnInfo } from "../../shared/records";
import type { Support, Topic } from "./support";
const names: Record<Topic, string> = {
  greeting: "GREETING",
  shipping: "SHIPPING",
  returns: "RETURN_ORDER",
  opened: "RETURN_ORDER",
  damage: "DAMAGE_POLICY",
  cancelPolicy: "CANCELLATION_POLICY",
  cod: "CASH_ON_DELIVERY",
  medical: "MEDICAL_QUESTION",
  discount: "DISCOUNT",
  offtopic: "OFF_TOPIC",
  unknown: "UNKNOWN",
  lookup: "ORDER_STATUS",
  cancel: "CANCEL_ORDER",
  human: "HUMAN_REQUEST",
  damaged: "DAMAGED_ITEM",
};
export function outcome(
  support: Support,
  result: Awaited<ReturnType<Support["respond"]>>,
): TurnInfo {
  const { event } = result;
  const order = support.tools.current;
  const info: TurnInfo = {
    intent: names[support.topic],
    orderId: order?.id ?? null,
    outcome: "RESOLVED",
    summary: "",
    actionCompleted: false,
  };
  if (event?.type === "handoff") {
    info.outcome = "HANDED_OFF";
    info.actionCompleted = true;
    info.summary = event.handoff.reason + ". " + event.handoff.summary;
  } else if (event?.type === "clearOrder") {
    info.outcome = "UNRESOLVED";
    info.summary = "Order verification was not completed.";
  } else if (event?.type === "order") {
    const { id, status } = event.order;
    if (event.receipt) {
      info.actionCompleted = true;
      info.intent = "CANCEL_ORDER";
      info.summary = `Customer confirmed cancellation of ${id} while it was in Processing. Order cancelled.`;
    } else if (result.played) {
      info.outcome = "UNRESOLVED";
      info.summary = `Cancellation requested for ${id}. Confirmation pending.`;
    } else if (support.topic === "cancel")
      info.summary = `Cancellation refused for ${id}. Status: ${status}.`;
    else if (support.topic === "returns")
      info.summary = `Discussed return eligibility for ${id} (${status}).`;
    else info.summary = `Checked ${id}. Status: ${status}.`;
  } else {
    if (["unknown", "offtopic", "greeting"].includes(support.topic))
      info.outcome = "UNRESOLVED";
    info.summary =
      (
        {
          unknown: "Information unavailable. A human handoff was offered.",
          offtopic: "Redirected the caller to Aura support.",
          greeting: "No support request yet.",
          cancel: "Cancellation was not confirmed. No order was cancelled.",
          medical: "Advised the caller to consult a doctor.",
          opened: "Explained why the return is ineligible.",
        } as Partial<Record<Topic, string>>
      )[support.topic] ??
      "Answered a question about " +
        info.intent.toLowerCase().replaceAll("_", " ") +
        ".";
  }
  return info;
}
