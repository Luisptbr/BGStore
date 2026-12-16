"use client";

import { Cookie, Settings2 } from "lucide-react";
import { useEffect, useState } from "react";
import { CURRENT_COOKIE_POLICY_VERSION } from "@core/application/ports/consent.ports";
import { Button } from "@presentation/components/ui/button";

const CONSENT_COOKIE_NAME = "chatuba_consent";

interface StoredConsent {
  necessary: true;
  preferences: boolean;
  analytics: boolean;
  marketing: boolean;
  policyVersion: string;
}

export function readClientConsentCookie(): StoredConsent | null {
  if (typeof document === "undefined") {
    return null;
  }

  const entry = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${CONSENT_COOKIE_NAME}=`));

  if (!entry) {
    return null;
  }

  try {
    const raw = decodeURIComponent(entry.slice(CONSENT_COOKIE_NAME.length + 1));
    const parsed = JSON.parse(raw) as StoredConsent;
    return parsed.policyVersion === CURRENT_COOKIE_POLICY_VERSION ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Banner de Consentimento de Cookies (LGPD) conectado à API /api/v1/consent.
 * Desenvolvedor: Luis "BG"
 */
export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [preferences, setPreferences] = useState(true);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    const existing = readClientConsentCookie();
    if (!existing) {
      setVisible(true);
    }
  }, []);

  async function saveChoice(choice: {
    preferences: boolean;
    analytics: boolean;
    marketing: boolean;
  }) {
    setSaving(true);
    try {
      const response = await fetch("/api/v1/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(choice),
      });

      if (response.ok) {
        setVisible(false);
      }
    } finally {
      setSaving(false);
    }
  }

  if (!visible) {
    return null;
  }

  return (
    <aside
      aria-label="Preferências de cookies LGPD"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-card/95 p-4 shadow-2xl backdrop-blur-md sm:bottom-4 sm:left-4 sm:right-auto sm:max-w-lg sm:rounded-xl sm:border"
    >
      <div className="flex items-start gap-3">
        <Cookie className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
        <div className="space-y-2">
          <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">
            Privacidade e Cookies (LGPD)
          </h3>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Usamos cookies essenciais (HttpOnly e seguros) para autenticação, proteção anti-fraude
            e sacola de compras. Você escolhe se deseja ativar cookies de preferências, analytics e
            marketing.
          </p>
        </div>
      </div>

      {customizing && (
        <div className="mt-4 space-y-2.5 rounded-lg border border-border bg-background/70 p-3 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-semibold text-foreground">Essenciais (Segurança e Sessão)</p>
              <p className="text-muted-foreground">Obrigatórios para login, carrinho e checkout.</p>
            </div>
            <span className="font-bold uppercase text-accent">Sempre ativo</span>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span>
              <strong className="block text-foreground">Preferências</strong>
              <span className="text-muted-foreground">Lembra tamanho favorito e filtros.</span>
            </span>
            <input
              type="checkbox"
              checked={preferences}
              onChange={(e) => setPreferences(e.target.checked)}
              className="h-4 w-4 accent-accent"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span>
              <strong className="block text-foreground">Analytics</strong>
              <span className="text-muted-foreground">Métricas anônimas de desempenho dos drops.</span>
            </span>
            <input
              type="checkbox"
              checked={analytics}
              onChange={(e) => setAnalytics(e.target.checked)}
              className="h-4 w-4 accent-accent"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span>
              <strong className="block text-foreground">Marketing</strong>
              <span className="text-muted-foreground">Recomendações personalizadas de coleções.</span>
            </span>
            <input
              type="checkbox"
              checked={marketing}
              onChange={(e) => setMarketing(e.target.checked)}
              className="h-4 w-4 accent-accent"
            />
          </label>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          disabled={saving}
          onClick={() => saveChoice({ preferences: true, analytics: true, marketing: true })}
        >
          Aceitar todos
        </Button>

        <Button
          size="sm"
          variant="outline"
          disabled={saving}
          onClick={() => saveChoice({ preferences: false, analytics: false, marketing: false })}
        >
          Apenas essenciais
        </Button>

        {customizing ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={saving}
            onClick={() => saveChoice({ preferences, analytics, marketing })}
          >
            Salvar escolhas
          </Button>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            disabled={saving}
            onClick={() => setCustomizing(true)}
          >
            <Settings2 className="h-3.5 w-3.5" />
            Personalizar
          </Button>
        )}
      </div>
    </aside>
  );
}
