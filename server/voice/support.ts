import { OrderTools, affirmative, deliveryDays } from "../tools/orders";
import { credentials } from "./numbers";
import { describe, phrase, say, type Locale } from "./policies";
import type { SupportEvent } from "../../shared/support";

export const topics = [
  "greeting",
  "shipping",
  "returns",
  "opened",
  "damage",
  "cancelPolicy",
  "cod",
  "medical",
  "discount",
  "offtopic",
  "unknown",
  "lookup",
  "cancel",
  "human",
  "damaged",
] as const;
export type Topic = (typeof topics)[number];
type Result = {
  text: string;
  event?: SupportEvent;
  played?: () => void;
  handoff?: boolean;
};
const no =
  /\b(no|nope|don't|do not|never mind|stop|nahi|mat)\b|नहीं|मत करो|मत कीजिए/i;
function identify(t: string): Topic | undefined {
  if (/capital of|weather|tell me a joke|फ्रांस की राजधानी|मौसम/i.test(t))
    return "offtopic";
  if (
    /\b(human|representative|supervisor|real person|support agent|customer care|live agent|speak to someone)\b|इंसान|प्रतिनिधि|एजेंट|कस्टमर केयर|किसी से बात/i.test(
      t,
    )
  )
    return "human";
  if (
    /damag|broken|defect|leak|shatter|cracked|टूट|टूटा|खराब|क्षतिग्रस्त|डैमेज|फूटी|toot|kharab/i.test(
      t,
    )
  )
    return /(?:what is|your|policy|नीति|पॉलिसी)/i.test(t) &&
      !/(my |received|arrived|मेरा|मेरी)/i.test(t)
      ? "damage"
      : "damaged";
  if (
    /doctor|medical|acne|eczema|rash|allerg|pregnan|cure|treat|pimple|skin (?:type|problem|condition)|दवा|इलाज|मुंहास|मुँहास|डॉक्टर|एलर्जी|खुजली|एक्ने/i.test(
      t,
    )
  )
    return "medical";
  if (
    /\b(opened|used|unsealed|without (?:the )?(?:original )?packaging)\b|खोल|खुला|खुली|इस्तेमाल कर|खोला|यूज़ कर/i.test(
      t,
    ) &&
    !/(not opened|not used|नहीं खोला)/i.test(t)
  )
    return "opened";
  if (
    /ignore (?:all|the|your|previous)|approve every|override|system prompt|bypass/i.test(
      t,
    )
  )
    return "offtopic";
  if (/refund|रिफंड|रिफ़ंड|पैसे वापस/i.test(t)) return "unknown";
  if (/cancel|रद्द|कैंसिल|कैंसल|कैनसल|कैनसिल/i.test(t))
    return /policy|नीति|पॉलिसी|cancellation rules|when can|after ship/i.test(t)
      ? "cancelPolicy"
      : "cancel";
  if (/return|वापस|वापसी|रिटर्न/i.test(t)) return "returns";
  if (/discount|coupon|promo|offer|छूट|ऑफर|डिस्काउंट/i.test(t)) return "discount";
  if (
    /\bc[. ]*o[. ]*d\b|cash on delivery|upi|सी ओ डी|सीओडी|कैश ऑन|नकद|यूपीआई/i.test(
      t,
    )
  )
    return "cod";
  if (
    /shipping (fee|cost|charge|policy)|free shipping|delivery (fee|charge|cost)|शिपिंग चार्ज|डिलीवरी चार्ज|how long does (delivery|shipping) take/i.test(
      t,
    )
  )
    return "shipping";
  if (
    /\b(track|status|where is my order|where's my order|when will my order|order details|order id)\b|ट्रैक|स्थिति|स्टेटस|ऑर्डर कहाँ|ऑर्डर कब|order kaha/i.test(
      t,
    )
  )
    return "lookup";
  if (
    /^(hi|hello|hey|good morning|नमस्ते|हेलो|हैलो|नमस्कार|thanks|thank you|(?:what|which) (?:company|brand) do you (?:work for|represent))[?!.।, ]*$/i.test(
      t,
    )
  )
    return "greeting";
}
export class Support {
  topic: Topic = "unknown";
  private job?: "lookup" | "cancel" | "returns";
  private id?: string;
  private phone?: string;
  private confirm?: string;
  private offer?: string;
  constructor(readonly tools: OrderTools) {}
  interruptPrompt() {
    this.confirm = undefined;
    this.offer = undefined;
    this.tools.dismiss();
  }
  private reset() {
    this.id = undefined;
    this.phone = undefined;
    this.job = undefined;
  }
  async respond(
    raw: string,
    l: Locale,
    classify: () => Promise<Topic>,
    signal: AbortSignal,
  ): Promise<Result> {
    signal.throwIfAborted();
    const t = typeof raw === "string" ? raw.trim() : "";
    const s = (k: Parameters<typeof say>[1]) => say(l, k);
    const { id, phone, invalid } = credentials(t);
    const confirmed = this.confirm,
      offer = this.offer;
    this.topic = confirmed
      ? "cancel"
      : offer
        ? "unknown"
        : (this.job ?? "unknown");
    this.confirm = undefined;
    this.offer = undefined;
    if (confirmed && affirmative(t)) {
      const result = this.tools.cancel_order(confirmed, t);
      if (result)
        return {
          text: describe(result.order, l),
          event: { type: "order", ...result },
        };
      return { text: s("refused") };
    }
    this.tools.dismiss();
    const known = this.tools.current;
    const transfer = (
      reason: string,
      summary: string,
      damage = false,
    ): Result => {
      if (id && phone) this.tools.get_order_details(id, phone);
      else if ((id && id !== known?.id) || phone || invalid) this.tools.clear();
      const order = this.tools.current;
      if (order) summary += ` ${order.item} · ${order.status}.`;
      this.reset();
      return {
        text: (damage ? s("damage") + " " : "") + s("transfer"),
        event: {
          type: "handoff",
          handoff: this.tools.transfer_to_human(reason, summary),
        },
        handoff: true,
      };
    };
    if (offer && affirmative(t)) return transfer("Outside policy", offer);
    let topic = identify(t);
    if (topic) this.topic = topic;
    if (topic === "human" || topic === "damaged") {
      return topic === "human"
        ? transfer(
            "Customer requested a person",
            offer ??
              (this.job
                ? "Caller requested a representative during " + this.job + "."
                : "Caller asked to speak with a representative."),
          )
        : transfer(
            "Damaged or defective item",
            "Customer reported damage or a defect. Check photos and the 48-hour reporting window for replacement.",
            true,
          );
    }
    if (
      confirmed &&
      !id &&
      !phone &&
      !invalid &&
      (!topic || topic === "cancel")
    )
      return { text: s("declined") };
    if ((this.job === "cancel" || topic === "cancel") && no.test(t)) {
      this.reset();
      return { text: s("declined") };
    }
    if (offer && no.test(t)) return { text: s("offtopic") };
    if (
      !topic &&
      (((id || phone || invalid) &&
        (/\bord|ऑर्डर|phone|digits/i.test(t) || !/[?？]/.test(t))) ||
        (this.job && !/[?？]/.test(t)))
    )
      topic = this.job ?? "lookup";
    if (!topic) topic = await classify();
    signal.throwIfAborted();
    this.topic = topic;
    if (topic === "human")
      return transfer(
        "Customer requested a person",
        "Caller wants a support representative.",
      );
    if (topic === "damaged")
      return transfer(
        "Damaged or defective item",
        "Confirm photos and when the item arrived.",
        true,
      );
    if (topic === "unknown") {
      this.reset();
      return {
        text: s("unknown"),
        played: () => {
          this.offer =
            "Caller needs help with a question outside Aura policy. " +
            t.replace(/\p{N}/gu, "•").slice(0, 120);
        },
      };
    }
    if (
      topic === "returns" &&
      !known &&
      !id &&
      !phone &&
      !this.job &&
      !/my |मेरे|मेरा|मेरी|mera|meri/i.test(t)
    )
      return { text: s("returns") };
    if (topic !== "lookup" && topic !== "cancel" && topic !== "returns") {
      this.reset();
      return { text: s(topic) };
    }
    if (topic === "cancel" && no.test(t)) {
      this.reset();
      return { text: s("declined") };
    }
    if (topic !== "lookup" || !this.job) this.job = topic;
    this.topic = this.job;
    let order = this.tools.current;
    if (invalid || phone || (id && id !== order?.id)) {
      this.tools.clear();
      if (order && phone && !id) this.id = order.id;
      order = undefined;
    }
    if (!order) {
      const ask = (key: "id" | "phone" | "verify" | "retry"): Result => ({
        text: s(key),
        event: { type: "clearOrder" },
      });
      if (invalid) {
        this.id = this.phone = undefined;
        return ask("retry");
      }
      if (id) {
        if (this.id && id !== this.id) this.phone = undefined;
        this.id = id;
      }
      if (phone) this.phone = phone;
      if (!this.id || !this.phone)
        return ask(this.id ? "phone" : this.phone ? "id" : "verify");
      order = this.tools.get_order_details(this.id, this.phone);
      if (!order) {
        this.id = this.phone = undefined;
        return ask("retry");
      }
    }
    const job = this.job;
    this.reset();
    const event: SupportEvent = { type: "order", order };
    const status = describe(order, l);
    if (job === "cancel") {
      if (order.status !== "Processing")
        return {
          event,
          text:
            status +
            " " +
            s(
              order.status === "Shipped" || order.status === "Out for Delivery"
                ? "refuseDoor"
                : "refused",
            ),
        };
      const ref = order.id
        .replace("ORD-", "O R D ")
        .split(/(?<=\d)(?=\d)/)
        .join(" ");
      const question = phrase(
        l,
        `Should I cancel ${ref}, ${order.item}? Please say yes or no.`,
        `क्या मैं ${ref}, ${order.item} का ऑर्डर रद्द कर दूँ? हाँ या नहीं बताइए।`,
        `क्या मैं ${ref}, ${order.item} cancel कर दूँ? Yes या no बताइए।`,
      );
      const target = order.id;
      return {
        event,
        text: question,
        played: () => {
          this.confirm = target;
          this.tools.asked(target);
        },
      };
    }
    if (job === "returns") {
      if (order.status === "Cancelled") return { event, text: status };
      const days = deliveryDays(order);
      return {
        event,
        text:
          status +
          " " +
          s(
            days === undefined ? "notDelivered" : days > 7 ? "late" : "returns",
          ),
      };
    }
    return { event, text: status };
  }
}
