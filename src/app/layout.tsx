import type { Metadata } from "next";
import type { ReactNode } from "react";
import { CookieConsentBanner } from "@presentation/components/security/cookie-consent-banner";
import { StoreFooter, StoreHeader } from "@presentation/components/store/store-chrome";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Chatuba Store — Streetwear, Anime & Arte Autoral",
    template: "%s | Chatuba Store",
  },
  description:
    "Streetwear autoral em alta definição: drops limitados com estampas de anime, fotorrealismo e arte independente.",
  authors: [{ name: 'Luis "BG"' }],
};

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="pt-BR" className="dark">
      <body className="flex min-h-screen flex-col bg-background font-sans text-foreground">
        <StoreHeader />
        <div className="flex-1">{children}</div>
        <StoreFooter />
        <CookieConsentBanner />
      </body>
    </html>
  );
}
