"use client";

import { LogOut, MapPin, Package, Shield } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Button } from "@presentation/components/ui/button";

const ACCOUNT_LINKS = [
  { href: "/minha-conta/pedidos", label: "Meus Pedidos", icon: Package },
  { href: "/minha-conta/enderecos", label: "Endereços", icon: MapPin },
  { href: "/minha-conta/seguranca", label: "Segurança", icon: Shield },
];

export default function MinhaContaLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <main className="container py-10">
      <div className="mb-8 border-b border-border pb-6">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">Área do Cliente</p>
        <h1 className="mt-1 text-3xl font-black uppercase tracking-tight">Minha Conta</h1>
      </div>

      <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
        <aside className="space-y-2">
          <nav className="flex flex-col gap-1.5">
            {ACCOUNT_LINKS.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                    isActive
                      ? "border-accent bg-accent text-accent-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <Button
            variant="outline"
            size="sm"
            className="mt-4 w-full justify-start"
            onClick={handleLogout}
          >
            <LogOut className="h-4 w-4" />
            Sair da conta
          </Button>
        </aside>

        <section>{children}</section>
      </div>
    </main>
  );
}
