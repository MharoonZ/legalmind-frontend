import type { Metadata } from "next";
import "./globals.css";
import "./platform.css";
import { Header, SessionProvider } from "@/components/platform/session";

export const metadata: Metadata = {
  title: "LegalMind | Legal clarity, with a way forward",
  description:
    "Explore legal information with citations, connect with verified Wakeels, and manage your legal work.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        <SessionProvider>
          <Header />
          {children}
        </SessionProvider>
      </body>
    </html>
  );
}
