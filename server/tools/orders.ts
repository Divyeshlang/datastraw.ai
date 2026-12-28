import { createHmac } from "node:crypto";
import type { Order, Handoff } from "../../shared/support";
import type { ToolName } from "../../shared/records";
const orders: ReadonlyArray<Order & { phone: string; days?: number }> = [
  {
    id: "ORD-101",
    customer: "Priya Sharma",
    phone: "4321",
    item: "Vitamin C Serum (30ml)",
    value: 699,
    payment: "Prepaid",
    status: "Out for Delivery",
    notes: "BlueDart BD-982103. Expected by 6 PM today.",
  },
  {
    id: "ORD-102",
    customer: "Rahul Verma",
    phone: "8890",
    item: "Hydrating Sunscreen SPF 50",
    value: 499,
    payment: "Prepaid",
    status: "Delivered",
    notes: "Delhivery DL-441029. Delivered 14 days ago.",
    days: 14,
  },
  {
    id: "ORD-103",
    customer: "Ananya Patel",
    phone: "1177",
    item: "Green Tea Face Wash + Toner",
    value: 850,
    payment: "COD",
    status: "Processing",
    notes: "Ordered 3 hours ago.",
  },
  {
    id: "ORD-104",
    customer: "Karan Mehta",
    phone: "5602",
    item: "Night Repair Cream",
    value: 1250,
    payment: "Prepaid",
    status: "Delivered",
    notes: "BlueDart BD-982377. Delivered 3 days ago.",
    days: 3,
  },
  {
    id: "ORD-105",
    customer: "Sneha Iyer",
    phone: "7345",
    item: "Skincare Gift Box",
    value: 2799,
    payment: "Prepaid",
    status: "Shipped",
    notes: "Delhivery DL-441506. Expected in 2 days.",
  },
  {
    id: "ORD-106",
    customer: "Imran Khan",
    phone: "2468",
    item: "Rose Toner (glass bottle)",
    value: 450,
    payment: "COD",
    status: "Delivered",
    notes: "BlueDart BD-982410. Delivered yesterday.",
    days: 1,
  },
];
export const samples = orders.map(({ id, phone }) => ({ id, phone }));
export function deliveryDays(order: Order) {
  return orders.find((o) => o.id === order.id)?.days;
}
// Only cancelled demo status survives a refresh. A receipt never grants verification.
function receipt(id: string, secret: string) {
  return createHmac("sha256", secret)
    .update("aura:cancelled:v1:" + id)
    .digest("base64url");
}
export function affirmative(text: string) {
  if (typeof text !== "string") return false;
  return /^(?:yes|yes please|yes cancel it|yes please cancel it|yes cancel my order|yes i confirm|i confirm|हाँ|हां|जी हाँ|जी हां|हाँ कर दीजिए|हां कर दीजिए|haan|haan ji|जी हाँ रद्द कर दीजिए)$/iu.test(
    text
      .trim()
      .toLowerCase()
      .replace(/[.,!।]/gu, "")
      .replace(/\s+/g, " "),
  );
}
export class OrderTools {
  private verified?: Order;
  private pending?: string;
  private cancelled?: string;
  constructor(
    private readonly secret: string,
    private readonly log: (name: ToolName) => void = () => {},
  ) {}
  restore(token: string) {
    if (this.verified || this.cancelled || !token) return;
    this.cancelled = orders.find(
      (o) => o.status === "Processing" && receipt(o.id, this.secret) === token,
    )?.id;
  }
  get current() {
    return this.verified && { ...this.verified };
  }
  clear() {
    this.verified = undefined;
    this.pending = undefined;
  }
  get_order_details(id: string, digits: string) {
    this.log("get_order_details");
    this.clear();
    const match = orders.find((o) => o.id === id && o.phone === digits);
    if (!match) return;
    const { phone, days, ...order } = match;
    if (order.id === this.cancelled) order.status = "Cancelled";
    this.verified = order;
    return this.current;
  }
  // Called only when playback of the order-specific question has finished.
  asked(id: string) {
    this.pending = this.verified?.id === id ? id : undefined;
  }
  dismiss() {
    this.pending = undefined;
  }
  cancel_order(id: string, answer: string) {
    this.log("cancel_order");
    const pending = this.pending;
    this.dismiss();
    const order = this.verified;
    if (
      !order ||
      order.id !== id ||
      order.status !== "Processing" ||
      pending !== id ||
      !affirmative(answer)
    )
      return;
    order.status = "Cancelled";
    this.cancelled = id;
    return { order: { ...order }, receipt: receipt(id, this.secret) };
  }
  transfer_to_human(reason: string, summary: string): Handoff {
    this.log("transfer_to_human");
    this.dismiss();
    return {
      customer: this.verified?.customer ?? "Unverified caller",
      order: this.verified?.id ?? "Not verified",
      reason,
      summary,
    };
  }
}
