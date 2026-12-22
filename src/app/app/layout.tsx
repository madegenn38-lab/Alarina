import type { Metadata } from "next";
import { AppShell } from "@/components/app/app-shell";
import "./app.css";

export const metadata: Metadata = {
  title: { default: "Dashboard", template: "%s · Alarina" },
};

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return <AppShell>{children}</AppShell>;
}
