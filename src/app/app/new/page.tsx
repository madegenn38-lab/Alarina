import type { Metadata } from "next";
import { NewTransactionForm } from "@/components/app/new-transaction";

export const metadata: Metadata = { title: "New transaction" };

export default function NewTransactionPage() {
  return <NewTransactionForm />;
}
