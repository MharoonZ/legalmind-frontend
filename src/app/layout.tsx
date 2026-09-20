import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ask a question | LegalMind",
  description: "Ask LegalMind questions and inspect the returned legal evidence.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
