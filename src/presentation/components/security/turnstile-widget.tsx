"use client";

import { useEffect, useRef } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          action?: string;
          theme?: "dark" | "light" | "auto";
          language?: string;
          callback: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
        },
      ) => string;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

const TURNSTILE_SCRIPT_ID = "cf-turnstile-script";
const TURNSTILE_SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

export interface TurnstileWidgetProps {
  action: "register" | "login" | "resend-verification" | "forgot-password" | "checkout";
  onVerify: (token: string) => void;
  onExpire?: () => void;
  resetKey?: number;
}

/**
 * Widget Cloudflare Turnstile em modo explícito (dark theme + action binding anti-replay).
 * Desenvolvedor: Luis "BG"
 */
export function TurnstileWidget({
  action,
  onVerify,
  onExpire,
  resetKey = 0,
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onVerifyRef = useRef(onVerify);
  const onExpireRef = useRef(onExpire);

  onVerifyRef.current = onVerify;
  onExpireRef.current = onExpire;

  const siteKey =
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "1x00000000000000000000AA";

  useEffect(() => {
    let isCancelled = false;

    const mountWidget = () => {
      if (isCancelled || !containerRef.current || !window.turnstile) {
        return;
      }

      if (widgetIdRef.current) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }

      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        action,
        theme: "dark",
        language: "pt-BR",
        callback: (token) => onVerifyRef.current(token),
        "expired-callback": () => {
          onVerifyRef.current("");
          onExpireRef.current?.();
        },
        "error-callback": () => {
          onVerifyRef.current("");
        },
      });
    };

    if (window.turnstile) {
      mountWidget();
    } else {
      let script = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement("script");
        script.id = TURNSTILE_SCRIPT_ID;
        script.src = TURNSTILE_SCRIPT_SRC;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }

      const handleLoad = () => mountWidget();
      script.addEventListener("load", handleLoad);

      return () => {
        isCancelled = true;
        script?.removeEventListener("load", handleLoad);
        if (widgetIdRef.current && window.turnstile) {
          window.turnstile.remove(widgetIdRef.current);
          widgetIdRef.current = null;
        }
      };
    }

    return () => {
      isCancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [action, siteKey]);

  useEffect(() => {
    if (resetKey > 0 && widgetIdRef.current && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current);
      onVerifyRef.current("");
    }
  }, [resetKey]);

  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-border/70 bg-background/60 p-3">
      <div ref={containerRef} />
      <p className="mt-2 text-[11px] text-muted-foreground">
        Protegido por Cloudflare Turnstile — verificação anti-bot.
      </p>
    </div>
  );
}
