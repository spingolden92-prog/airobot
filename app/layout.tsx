import type { Metadata, Viewport } from "next";
import "./globals.css";
import Header from "@/components/Header";
import RegisterSW from "@/components/RegisterSW";
import SupportChat from "@/components/SupportChat";
import FloatingBits from "@/components/FloatingBits";
import { LanguageProvider } from "@/lib/i18n/provider";

export const metadata: Metadata = {
  title: "AIRobot",
  description: "Avvia il tuo robot ogni giorno",
  appleWebApp: { capable: true, title: "AIRobot", statusBarStyle: "black-translucent" },
  icons: { apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#050816",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="it">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=IBM+Plex+Sans:wght@400;500;600&display=swap" />
      </head>
      <body className="flex min-h-screen flex-col">
        <LanguageProvider>
        <div className="bg-[var(--panel)] border-b border-[var(--line)] px-4 py-1.5 text-center text-xs font-medium text-white">
        </div>
        <RegisterSW />
        <FloatingBits />
        <Header />
        <div className="flex-1">{children}</div>
        <footer className="px-4 pb-32 pt-8 text-center sm:pb-8 text-xs text-[var(--muted)]">        
        </footer>
        <SupportChat />
        </LanguageProvider>
      </body>
    </html>
  );
}
