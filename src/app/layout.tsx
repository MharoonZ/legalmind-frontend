import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LegalMind",
  description: "Legal PDF corpus ingestion and review.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
