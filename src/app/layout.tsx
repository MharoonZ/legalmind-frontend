import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SessionProvider } from "@/components/platform/session";
import { Chrome } from "@/components/platform/shell";
import { ToastProvider } from "@/components/platform/ui";
import { RealtimeProvider } from "@/components/platform/realtime";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f6f3" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1116" },
  ],
};
export const metadata: Metadata = {
  title: "LegalMind | Legal clarity, with a way forward",
  description:
    "Explore legal information with citations, connect with verified Wakeels, and manage your legal work.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('legalmind-theme');document.documentElement.dataset.theme=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light'}catch{document.documentElement.dataset.theme='light'}try{if(localStorage.getItem('legalmind-auth'))document.documentElement.setAttribute('data-auth','')}catch{}`,
          }}
        />
      </head>
      <body>
        <SessionProvider>
          <RealtimeProvider>
            <ToastProvider>
              <a className="skip-link" href="#main">
                Skip to content
              </a>
              <Chrome>{children}</Chrome>
            </ToastProvider>
          </RealtimeProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
