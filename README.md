# Chatuba Store

Loja virtual streetwear completa, segura e personalizável focada em estampas de **anime**, **fotorrealismo** e **arte autoral**, construída com **Clean Architecture**, **Clean Code**, **testes unitários em Vitest** e ambiente **Docker rodando no WSL Ubuntu**.

- **Desenvolvedor:** Luis "BG"

---

## Arquitetura & Stack

- **Frontend & BFF:** Next.js 15 (App Router), React 19, TypeScript (`strict: true`), Tailwind CSS e Shadcn/UI.
- **Domínio & Aplicação (`src/core/`):** 100% desacoplados de framework/banco (Value Objects imutáveis `Money`, `Email`, `Slug`, `Password`; Use Cases isolados e testados com fakes *in-memory*).
- **Banco de Dados & Cache:** PostgreSQL 16 + Prisma ORM + Redis 7 (Rate Limiting atômico via Lua Script e motor de risco Anti-Bot).
- **Segurança:**
  - Senhas com **Argon2id** (parâmetros OWASP).
  - Sessões exclusivas via cookies `HttpOnly`, `Secure`, `SameSite` com prefixos RFC 6265bis (`__Host-` / `__Secure-`) — **zero `localStorage`**.
  - **Refresh Token Rotation** com detecção de roubo/reuso (revogando toda a `familyId` e registrando `AuditLog`).
  - Cadastro com confirmação obrigatória de e-mail (`emailVerified: null` bloqueia login, área do cliente e checkout), tokens criptográficos (`crypto.randomBytes(32)`) salvos apenas como hash SHA-256, de uso único, expiração curta (1h ativação / 15 min reset) e revogação automática de tokens anteriores.
  - **Cloudflare Turnstile** validado no servidor (`action` + `hostname`): obrigatório em cadastro/reenvio/reset e condicional no login (após 3 falhas), cupons (após 3 inválidos) e checkout (em burst/risco).
  - **CSP dinâmica com `nonce` por requisição**, HSTS, `X-Frame-Options: DENY`, CSRF Guard (`Origin`/`Referer`) e `requireAuth({ checkDatabase: true })`.
  - **Checkout Zero Trust:** recálculo 100% no servidor, schema `.strict()`, reserva atômica de estoque contra *overselling*/*deadlock*, compensação em falha de gateway e Webhooks do Mercado Pago com **HMAC-SHA256 + `timingSafeEqual` + janela anti-replay de 5 min + Double-Check server-to-server**.
  - **LGPD:** Banner de consentimento granular persistido em `ConsentLog` com IP pseudonimizado (SHA-256).
- **Mídia, E-mail, Frete & Pagamentos:** Cloudinary (`f_auto,q_auto:best` + Signed Uploads SHA-1), React Email (SMTP Mailpit no Docker WSL / Resend em produção), Melhor Envio (Correios) e Mercado Pago (Pix, Cartão e Boleto).

---

## Como Rodar no WSL Ubuntu com Docker

No terminal do **WSL Ubuntu**, acesse a pasta do projeto e execute:

```bash
cp .env.example .env
docker compose up --build
```

Em outro terminal do **WSL Ubuntu**, aplique as migrations e popule o banco inicial (usuário admin `Luis "BG"`, coleções streetwear, cupom `BEMVINDO10` e banner hero):

```bash
docker compose exec app npm run db:migrate
docker compose exec app npm run db:seed
```

### Serviços Disponíveis Localmente
- **Loja (Next.js):** `http://localhost:3000`
- **Painel Admin:** `http://localhost:3000/admin` *(login seed: `admin@chatubastore.com.br` / `Chatuba@Admin2026!`)*
- **Healthcheck API:** `http://localhost:3000/api/v1/health`
- **Mailpit (Caixa de entrada local para testar e-mails de verificação e reset):** `http://localhost:8025`
- **PostgreSQL 16:** `localhost:5432`
- **Redis 7:** `localhost:6379`

---

## Comandos de Qualidade e Testes

```bash
# Testes unitários (22 arquivos / 72 testes)
docker compose exec app npm test

# Relatório de cobertura
docker compose exec app npm run test:coverage

# Tipagem estrita, lint e build de produção
docker compose exec app npm run typecheck
docker compose exec app npm run lint
docker compose exec app npm run build
```

---

## Checklist para Produção

1. Gerar segredos criptográficos únicos (`openssl rand -hex 32`) para `JWT_ACCESS_SECRET`, `CPF_HASH_PEPPER`, `PII_ENCRYPTION_KEY` (64 hex chars) e `INTERNAL_CRON_SECRET`.
2. Configurar `NODE_ENV=production` e `APP_URL=https://seudominio.com.br` (ativa automaticamente cookies `__Host-`/`__Secure-`, `Secure` e validação de `hostname` no Turnstile).
3. Apontar `DATABASE_URL` (Neon ou Supabase PostgreSQL), `REDIS_URL` (Upstash Redis), `EMAIL_PROVIDER=resend` + `RESEND_API_KEY`, chaves reais do **Cloudflare Turnstile**, **Cloudinary**, **Mercado Pago** (`MERCADOPAGO_ACCESS_TOKEN` e `MERCADOPAGO_WEBHOOK_SECRET`) e **Melhor Envio**.
4. Configurar o Webhook do Mercado Pago apontando para `https://seudominio.com.br/api/v1/webhooks/mercadopago`.
5. Agendar cron a cada 5 minutos chamando `POST https://seudominio.com.br/api/v1/internal/cron/expire-orders` com header `Authorization: Bearer <INTERNAL_CRON_SECRET>` para liberar reservas de Pix/Boleto expirados.
6. Alterar a senha inicial do usuário `ADMIN` após o primeiro deploy.
