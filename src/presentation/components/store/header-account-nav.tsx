"use client";

import { LayoutDashboard, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

interface SessionUserSummary {
  id: string;
  name: string;
  role: "CUSTOMER" | "ADMIN";
}

/**
 * Navegação de conta sensível à sessão real via cookie HttpOnly (/api/v1/auth/me).
 * Nunca utiliza localStorage.
 * Desenvolvedor: Luis "BG"
 */
export function HeaderAccountNav() {
  const pathname = usePathname();
  const [user, setUser] = useState<SessionUserSummary | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadSession() {
      try {
        const response = await fetch("/api/v1/auth/me", { cache: "no-store" });
        if (!cancelled) {
          if (response.ok) {
            const data = (await response.json()) as { user: SessionUserSummary };
            setUser(data.user);
          } else {
            setUser(null);
          }
        }
      } catch {
        if (!cancelled) {
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setChecked(true);
        }
      }
    }

    void loadSession();
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  if (!checked || !user) {
    return (
      <Link
        href="/login"
        className="inline-flex h-9 items-center gap-2 rounded-md border border-border px-3 text-xs font-semibold uppercase tracking-wider text-foreground transition-colors hover:bg-secondary"
      >
        <User className="h-4 w-4" />
        <span className="hidden sm:inline">Entrar</span>
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {user.role === "ADMIN" && (
        <Link
          href="/admin"
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-accent/60 bg-accent/15 px-3 text-xs font-bold uppercase tracking-wider text-accent transition-colors hover:bg-accent hover:text-accent-foreground"
        >
          <LayoutDashboard className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Admin</span>
        </Link>
      )}

      <Link
        href="/minha-conta/pedidos"
        className="inline-flex h-9 items-center gap-2 rounded-md border border-border px-3 text-xs font-semibold uppercase tracking-wider text-foreground transition-colors hover:bg-secondary"
      >
        <User className="h-4 w-4" />
        <span className="hidden sm:inline">Minha Conta</span>
      </Link>
    </div>
  );
}
