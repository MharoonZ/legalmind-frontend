import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ask a question | LegalMind",
  description: "LegalMind Sprint 1 question and evidence demonstration.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
