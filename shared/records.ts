import type { Settings } from "./settings";
export type ToolName =
  "get_order_details" | "cancel_order" | "transfer_to_human";
export type TurnInfo = {
  intent: string;
  orderId: string | null;
  outcome: "RESOLVED" | "UNRESOLVED" | "HANDED_OFF";
  summary: string;
  actionCompleted: boolean;
};
export type VoiceSnapshot = Pick<
  Settings,
  "speed" | "tone" | "voice" | "language"
> & { reply_length: Settings["length"] };
export function snapshot({
  speed,
  tone,
  length,
  voice,
  language,
}: Settings): VoiceSnapshot {
  return { speed, tone, voice, language, reply_length: length };
}
export type LiveEvent =
  | { type: "partial"; text: string }
  | { type: "customer"; text: string; language: string; end_s?: number }
  | { type: "tool"; name: ToolName }
  | { type: "outcome"; info: TurnInfo }
  | {
      type: "speaking";
      id: number;
      text: string;
      settings: VoiceSnapshot;
      reply: boolean;
    };
export type Line = {
  speaker: "Customer" | "Aria";
  text: string;
  at: number;
  ms?: number;
  interrupted?: boolean;
};
export type CallRecord = {
  call_id: string;
  customer_intent: string;
  order_id: string | null;
  customer_verified: boolean;
  resolution_status: TurnInfo["outcome"];
  tools_used: ToolName[];
  handed_off_to_human: boolean;
  language: string;
  customer_sentiment: "POSITIVE" | "NEGATIVE" | "NEUTRAL";
  voice_settings: VoiceSnapshot;
  call_summary: string;
};
export type SavedCall = {
  started: number;
  ended: number;
  lines: Line[];
  record: CallRecord;
  error?: string;
  handoff?: import("./support").Handoff;
};
export type LiveView = { lines: Line[]; partial: string; tools: ToolName[] };
