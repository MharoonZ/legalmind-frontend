import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LegalMind | Ask & inspect",
  description: "Test LegalMind answers against the evidence returned by your local backend.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
