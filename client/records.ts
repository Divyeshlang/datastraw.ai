import {
  snapshot,
  type CallRecord,
  type LiveEvent,
  type LiveView,
  type SavedCall,
  type TurnInfo,
} from "../shared/records";
import type { Settings } from "../shared/settings";

// Timing only. Provider VAD still decides when to interrupt or reply.
export function audibleFrame(pcm: Int16Array) {
  let energy = 0;
  for (const sample of pcm) energy += sample * sample;
  return energy > pcm.length * 230 ** 2;
}
// Prefer local audio because the recognizer can include trailing silence.
export function speechEnd(
  origin: number | undefined,
  seconds: number | undefined,
  detected: number | undefined,
  now: number,
  audible?: number,
) {
  const cutoff = detected ?? now;
  if (audible !== undefined && audible <= cutoff && cutoff - audible < 2500)
    return audible;
  if (origin !== undefined && typeof seconds === "number" && seconds > 0) {
    const end = origin + seconds * 1000;
    if (end <= now && now - end < 15000) return end;
  }
  return detected ?? now;
}
export class Journal {
  private started = Date.now();
  private lines: LiveView["lines"] = [];
  private partial = "";
  private pending?: Extract<LiveEvent, { type: "speaking" }>;
  private speaking = false;
  private waiting = false;
  private info?: TurnInfo;
  private completedAction?: TurnInfo;
  private lastEnd?: number;
  private record: CallRecord;
  constructor(
    initial: Settings,
    private show: (view: LiveView) => void,
  ) {
    this.record = {
      call_id:
        "CALL-" +
        Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) =>
          byte.toString(16).padStart(2, "0"),
        )
          .join("")
          .toUpperCase(),
      customer_intent: "UNKNOWN",
      order_id: null,
      customer_verified: false,
      resolution_status: "UNRESOLVED",
      tools_used: [],
      handed_off_to_human: false,
      language: "Unknown",
      customer_sentiment: "NEUTRAL",
      voice_settings: snapshot(initial),
      call_summary: "No customer request was recorded.",
    };
  }
  private update() {
    this.show({
      lines: [...this.lines],
      partial: this.partial,
      tools: [...this.record.tools_used],
    });
  }
  receive(e: LiveEvent, end?: number) {
    const r = this.record;
    switch (e.type) {
      case "customer":
        if (this.speaking) this.interrupt();
        this.partial = "";
        this.lastEnd = end;
        this.waiting = true;
        this.info = undefined;
        this.lines.push({ speaker: "Customer", text: e.text, at: Date.now() });
        r.language = e.language;
        if (
          /angry|frustrat|unhappy|terrible|upset|disappointed|नाराज़|परेशान|गुस्सा|खराब/i.test(
            e.text,
          )
        )
          r.customer_sentiment = "NEGATIVE";
        else if (
          /\b(thank you|thanks|great|excellent|happy)\b|धन्यवाद|शुक्रिया/i.test(
            e.text,
          )
        )
          r.customer_sentiment = "POSITIVE";
        break;
      case "partial":
        this.partial = e.text;
        break;
      case "tool":
        r.tools_used.push(e.name);
        break;
      case "outcome":
        this.info = e.info;
        if (e.info.intent !== "GREETING") r.customer_intent = e.info.intent;
        r.order_id = e.info.orderId;
        r.customer_verified = !!e.info.orderId;
        if (e.info.actionCompleted) this.commit();
        break;
      case "speaking":
        this.pending = e;
        return;
    }
    this.update();
  }
  private commit() {
    const info = this.info;
    if (!info) return;
    const r = this.record;
    if (
      this.completedAction &&
      info.intent === "ORDER_STATUS" &&
      info.orderId === this.completedAction.orderId &&
      info.outcome === "RESOLVED"
    ) {
      r.customer_intent = this.completedAction.intent;
      r.resolution_status = this.completedAction.outcome;
      r.call_summary = this.completedAction.summary + " " + info.summary;
    } else if (info.intent !== "GREETING" || r.customer_intent === "UNKNOWN") {
      r.customer_intent = info.intent;
      r.resolution_status = info.outcome;
      r.call_summary = info.summary;
    }
    if (info.actionCompleted) this.completedAction = info;
    this.info = undefined;
    r.handed_off_to_human ||= info.outcome === "HANDED_OFF";
    this.waiting = false;
  }
  playback(start: number) {
    if (!this.pending) return;
    const { text, reply, settings } = this.pending;
    this.pending = undefined;
    this.speaking = true;
    this.record.voice_settings = settings;
    const ms =
      reply && this.lastEnd !== undefined
        ? Math.max(0, Math.round(start - this.lastEnd))
        : undefined;
    this.lines.push({ speaker: "Aria", text, at: Date.now(), ms });
    this.update();
  }
  played() {
    if (this.speaking) this.commit();
    this.speaking = false;
    this.info = undefined;
  }
  interrupt() {
    this.pending = undefined;
    if (this.speaking) {
      const last = this.lines.length - 1;
      this.lines[last] = { ...this.lines[last], interrupted: true };
      this.speaking = false;
    }
    this.partial = "";
    this.info = undefined;
    this.update();
  }
  finish(error?: string): SavedCall {
    const partial = this.partial;
    const r = this.record;
    if (this.waiting && !this.info?.actionCompleted) {
      if (this.info) r.customer_intent = this.info.intent;
      r.resolution_status = "UNRESOLVED";
      r.call_summary = "The call ended before the response was completed.";
    }
    this.interrupt();
    if (partial)
      this.lines.push({
        speaker: "Customer",
        text: partial,
        at: Date.now(),
        interrupted: true,
      });
    return {
      started: this.started,
      ended: Date.now(),
      lines: this.lines,
      record: r,
      error,
    };
  }
}
