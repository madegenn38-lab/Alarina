"use client";

import {
  otherRole,
  statusLabels,
  type Role,
  type Transaction,
  type TransactionStatus,
} from "@/lib/store";
import type { User } from "@/lib/auth";

export function StatusBadge({ status }: { status: TransactionStatus }) {
  return <span className={`status status-${status}`}>{statusLabels[status]}</span>;
}

/** Which side the signed-in user is on. Falls back to whoever created it. */
export function myRole(t: Transaction, user: User | null | undefined): Role {
  if (user?.name === t.buyerName) return "buyer";
  if (user?.name === t.sellerName) return "seller";
  return t.createdBy;
}

/** Whose move it is, or null when nobody (or only Alarina) needs to act. */
export function waitingOn(t: Transaction): Role | null {
  switch (t.status) {
    case "negotiating": {
      const last = t.offers[t.offers.length - 1];
      return last ? otherRole(last.by) : null;
    }
    case "awaiting_payment":
    case "delivered":
      return "buyer";
    case "in_progress":
      return "seller";
    default:
      return null;
  }
}

export const nextStepText: Record<TransactionStatus, Record<Role, string>> = {
  negotiating: {
    buyer: "Review the latest offer",
    seller: "Review the latest offer",
  },
  awaiting_payment: { buyer: "Pay into Alarina", seller: "Waiting for the buyer to pay" },
  in_progress: { buyer: "Waiting for delivery", seller: "Deliver and mark as delivered" },
  delivered: { buyer: "Check the delivery and confirm", seller: "Waiting for the buyer to confirm" },
  disputed: { buyer: "Alarina is reviewing the case", seller: "Alarina is reviewing the case" },
  completed: { buyer: "Done", seller: "Done" },
  cancelled: { buyer: "Closed", seller: "Closed" },
};

export const progressSteps = [
  { key: "negotiating", label: "Terms agreed" },
  { key: "awaiting_payment", label: "Payment held" },
  { key: "in_progress", label: "Delivered" },
  { key: "delivered", label: "Payment released" },
] as const;

/** Number of progress steps completed, 0–4. */
export function progressCount(t: Transaction): number {
  switch (t.status) {
    case "negotiating":
      return 0;
    case "awaiting_payment":
      return 1;
    case "in_progress":
      return 2;
    case "delivered":
      return 3;
    case "completed":
      return 4;
    case "disputed":
      return t.deliveryNote ? 3 : 2;
    case "cancelled":
      return 0;
  }
}
