export type Order = {
  id: string;
  customer: string;
  item: string;
  value: number;
  payment: "Prepaid" | "COD";
  status:
    "Processing" | "Shipped" | "Out for Delivery" | "Delivered" | "Cancelled";
  notes: string;
};
export type Handoff = {
  customer: string;
  order: string;
  reason: string;
  summary: string;
};
export type SupportEvent =
  | { type: "order"; order: Order; receipt?: string }
  | { type: "handoff"; handoff: Handoff }
  | { type: "clearOrder" };
