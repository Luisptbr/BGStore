import type { Metadata } from "next";
import type { ReactNode } from "react";
import { EmberBackdrop } from "@presentation/components/effects/ember-backdrop";
import { CookieConsentBanner } from "@presentation/components/security/cookie-consent-banner";
import { StoreFooter, StoreHeader } from "@presentation/components/store/store-chrome";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Chatuba Store — Streetwear • Authorial Art",
    template: "%s | Chatuba Store",
  },
  description:
    "Streetwear autoral em alta definição: drops limitados com estampas de anime, fotorrealismo e arte independente.",
  authors: [{ name: "Minibiz.com.br", url: "https://minibiz.com.br" }],
  openGraph: {
    title: "Chatuba Store — Streetwear • Authorial Art",
    description:
      "Streetwear autoral em alta definição: drops limitados com estampas de anime, fotorrealismo e arte independente.",
    images: [{ url: "/brand/chatuba-logo.webp", width: 960, height: 535, alt: "Chatuba Store" }],
  },
};

interface RootLayoutProps {
  children: ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="pt-BR" className="dark">
      <body className="relative flex min-h-screen flex-col overflow-x-hidden bg-background font-sans text-foreground">
        <EmberBackdrop />
        <StoreHeader />
        <div className="relative z-10 flex-1">{children}</div>
        <StoreFooter />
        <CookieConsentBanner />
      </body>
    </html>
  );
}
