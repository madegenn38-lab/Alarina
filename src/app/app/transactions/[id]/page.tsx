import type { Metadata } from "next";
import { Suspense } from "react";
import { TransactionDetail } from "@/components/app/transaction-detail";

export const metadata: Metadata = { title: "Transaction" };

export default function TransactionPage({
  params,
}: PageProps<"/app/transactions/[id]">) {
  return (
    <Suspense fallback={<div className="app-loading">Loading…</div>}>
      <TransactionDetail params={params} />
    </Suspense>
  );
}
