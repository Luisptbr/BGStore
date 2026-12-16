"use client";

import { Image as ImageIcon, LayoutDashboard, Package, ShoppingCart, Tag } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const ADMIN_NAV = [
  { href: "/admin", label: "Visão Geral", icon: LayoutDashboard },
  { href: "/admin/produtos", label: "Produtos", icon: Package },
  { href: "/admin/pedidos", label: "Pedidos & Rastreio", icon: ShoppingCart },
  { href: "/admin/cupons", label: "Cupons", icon: Tag },
  { href: "/admin/vitrine", label: "Vitrine & Banners", icon: ImageIcon },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <main className="container py-10">
      <div className="mb-8 border-b border-border pb-6">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">
          Acesso Restrito • Role ADMIN
        </p>
        <h1 className="mt-1 text-3xl font-black uppercase tracking-tight">
          Painel Administrativo — Chatuba Store
        </h1>
      </div>

      <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
        <aside>
          <nav className="flex flex-col gap-1.5">
            {ADMIN_NAV.map((item) => {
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
        </aside>

        <section>{children}</section>
      </div>
    </main>
  );
}
