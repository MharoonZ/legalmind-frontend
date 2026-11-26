import type { Metadata } from "next";
import "./globals.css";
import "./platform.css";
import "./theme.css";
import { Header, SessionProvider } from "@/components/platform/session";
import { RealtimeProvider } from "@/components/platform/realtime";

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
            __html: `try{var t=localStorage.getItem('legalmind-theme');document.documentElement.dataset.theme=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light'}catch{document.documentElement.dataset.theme='light'}`,
          }}
        />
      </head>
      <body>
        <SessionProvider>
          <RealtimeProvider>
            <Header />
            {children}
          </RealtimeProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
