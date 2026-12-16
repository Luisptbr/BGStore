import { ShieldCheck, ShoppingBag, User } from "lucide-react";
import Link from "next/link";

/**
 * Cabeçalho editorial streetwear da Chatuba Store.
 * Desenvolvedor: Luis "BG"
 */
export function StoreHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/90 backdrop-blur-md">
      <div className="bg-accent px-4 py-1.5 text-center text-[11px] font-bold uppercase tracking-[0.2em] text-accent-foreground">
        Drop 01 Disponível • Estampas Autorais em Algodão 240g/m² • Cupom BEMVINDO10
      </div>

      <div className="container flex h-16 items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2">
          <span className="text-lg font-black uppercase tracking-[0.16em] text-foreground sm:text-xl">
            Chatuba <span className="text-accent">Store</span>
          </span>
        </Link>

        <nav
          aria-label="Navegação principal"
          className="hidden items-center gap-7 text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground md:flex"
        >
          <Link href="/catalogo" className="transition-colors hover:text-foreground">
            Catálogo
          </Link>
          <Link href="/catalogo?colecao=anime" className="transition-colors hover:text-foreground">
            Anime
          </Link>
          <Link
            href="/catalogo?colecao=fotorrealismo"
            className="transition-colors hover:text-foreground"
          >
            Fotorrealismo
          </Link>
          <Link
            href="/catalogo?colecao=arte-autoral"
            className="transition-colors hover:text-foreground"
          >
            Arte Autoral
          </Link>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/login"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-border px-3 text-xs font-semibold uppercase tracking-wider text-foreground transition-colors hover:bg-secondary"
          >
            <User className="h-4 w-4" />
            <span className="hidden sm:inline">Conta</span>
          </Link>

          <Link
            href="/carrinho"
            aria-label="Abrir carrinho"
            className="inline-flex h-9 items-center gap-2 rounded-md bg-secondary px-3 text-xs font-semibold uppercase tracking-wider text-foreground transition-colors hover:bg-secondary/80"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="hidden sm:inline">Sacola</span>
          </Link>
        </div>
      </div>
    </header>
  );
}

export function StoreFooter() {
  return (
    <footer className="border-t border-border bg-card/60">
      <div className="container grid gap-8 py-12 md:grid-cols-3">
        <div>
          <p className="text-base font-black uppercase tracking-[0.18em]">
            Chatuba <span className="text-accent">Store</span>
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            Streetwear autoral de alta definição: anime, fotorrealismo e drops limitados com
            acabamento premium.
          </p>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-foreground">Navegação</p>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li>
              <Link href="/catalogo" className="hover:text-foreground">
                Catálogo completo
              </Link>
            </li>
            <li>
              <Link href="/minha-conta/pedidos" className="hover:text-foreground">
                Acompanhar pedidos
              </Link>
            </li>
            <li>
              <Link href="/verificar-email" className="hover:text-foreground">
                Confirmar e-mail
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-foreground">
            Segurança &amp; Privacidade
          </p>
          <div className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <p>
              Sessões protegidas por cookies HttpOnly, criptografia de ponta e conformidade LGPD.
            </p>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Desenvolvido por <strong className="text-foreground">Luis &quot;BG&quot;</strong>
          </p>
        </div>
      </div>
    </footer>
  );
}
