import { ShieldCheck, ShoppingBag } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { HeaderAccountNav } from "@presentation/components/store/header-account-nav";

/**
 * Cabeçalho e rodapé editorial streetwear da Chatuba Store.
 * Desenvolvedor: Luis "BG"
 */
export function StoreHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-accent/20 bg-background/75 backdrop-blur-md">
      <div className="bg-gradient-to-r from-red-950 via-accent to-red-950 px-4 py-1.5 text-center text-[11px] font-bold uppercase tracking-[0.2em] text-accent-foreground">
        Drop 01 Disponível • Estampas Autorais em Algodão 240g/m² • Cupom BEMVINDO10
      </div>

      <div className="container flex h-16 items-center justify-between gap-4 sm:h-[72px]">
        <Link
          href="/"
          aria-label="Chatuba Store — Página Inicial"
          className="group flex items-center gap-2 focus:outline-none"
        >
          <Image
            src="/brand/chatuba-logo-header.webp"
            alt="Chatuba Store — Streetwear • Authorial Art"
            width={160}
            height={78}
            priority
            className="h-11 w-auto object-contain mix-blend-lighten transition-transform duration-200 group-hover:scale-[1.03] sm:h-12"
          />
          <span className="sr-only">Chatuba Store</span>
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
          <HeaderAccountNav />

          <Link
            href="/carrinho"
            aria-label="Abrir carrinho"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-border/80 bg-secondary/80 px-3 text-xs font-semibold uppercase tracking-wider text-foreground transition-colors hover:border-accent/50 hover:bg-secondary"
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
    <footer className="relative z-10 border-t border-accent/20 bg-zinc-950/75 backdrop-blur-md">
      <div className="container grid gap-8 py-12 md:grid-cols-3">
        <div>
          <Link href="/" aria-label="Chatuba Store — Página Inicial" className="inline-block">
            <Image
              src="/brand/chatuba-logo.webp"
              alt="Chatuba Store — Streetwear • Authorial Art"
              width={220}
              height={120}
              className="h-16 w-auto object-contain mix-blend-lighten"
            />
          </Link>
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
            Desenvolvido por{" "}
            <a
              href="https://minibiz.com.br"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-foreground transition-colors hover:text-accent"
            >
              Minibiz.com.br
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
