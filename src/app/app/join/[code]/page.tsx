import type { Metadata } from "next";
import { Suspense } from "react";
import { JoinDeal } from "@/components/app/join-deal";

export const metadata: Metadata = { title: "Join a deal" };

export default function JoinPage({ params }: PageProps<"/app/join/[code]">) {
  return (
    <Suspense fallback={<div className="app-loading">Loading…</div>}>
      <JoinDeal params={params} />
    </Suspense>
  );
}
