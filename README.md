# BGStore (Chatuba Store)

Loja virtual streetwear completa, segura e personalizável focada em estampas de **anime**, **fotorrealismo** e **arte autoral**, construída com **Clean Architecture**, **Clean Code**, **testes unitários em Vitest** e ambiente **Docker rodando no WSL Ubuntu**.

- **Desenvolvedor:** Luis "BG" — [Minibiz.com.br](https://minibiz.com.br)

---

## Principais Funcionalidades

- **Vitrine & Catálogo Streetwear:** Home dinâmica com banners configuráveis, coleções (*Anime*, *Fotorrealismo*, *Arte Autoral*, *Drops Limitados*), filtros por coleção, tamanho (`PP` a `OVERSIZED`), faixa de preço e busca.
- **Página de Produto em Alta Definição:** galeria com zoom interativo acompanhando o cursor, guia de medidas streetwear, seletor de cores (filtrando fotos por cor) e tamanhos com controle de estoque disponível real (`stockQuantity - reservedQuantity`).
- **Autenticação & Segurança Avançada:**
  - Cadastro com confirmação obrigatória de e-mail (`emailVerified: null` bloqueia sessão, área do cliente e checkout).
  - Tokens criptográficos (`crypto.randomBytes(32)`) persistidos apenas como hash SHA-256, de uso único, expiração curta (1h ativação / 15 min reset) e revogação automática de tokens anteriores.
  - Sessões exclusivas via cookies `HttpOnly`, `Secure`, `SameSite` com prefixos RFC 6265bis (`__Host-` / `__Secure-`) — **zero `localStorage`**.
  - **Refresh Token Rotation** com detecção de roubo/reuso (`familyId`) e `AuditLog`.
  - **Cloudflare Turnstile** validado no servidor (`action` + `hostname`): obrigatório em cadastro/reenvio/reset e condicional no login (após 3 falhas), cupons (após 3 inválidos) e checkout.
  - Senhas com **Argon2id** (OWASP), **CSP dinâmica com `nonce`**, HSTS, CSRF Guard (`Origin`/`Referer`) e `requireAuth({ checkDatabase: true })`.
- **Autopreenchimento de Endereço por CEP:** rota BFF server-side `/api/v1/cep/[zipCode]` (ViaCEP com fallback BrasilAPI e proteção anti-SSRF) com preenchimento automático de Rua, Bairro, Cidade e UF + foco automático no campo Número em **Meus Endereços** e **Checkout**.
- **Carrinho, Frete, Cupons & Checkout Zero Trust:**
  - Carrinho persistente via cookie `HttpOnly` com merge atômico automático no login.
  - Cálculo de frete (Melhor Envio / Correios) e validação server-side de cupons.
  - Checkout recalculando 100% no servidor (schema Zod `.strict()`), reserva atômica de estoque contra *overselling*/*deadlock*, compensação em falha de gateway, Mercado Pago (Pix, Cartão, Boleto) e Webhooks com **HMAC-SHA256 + `timingSafeEqual` + janela anti-replay de 5 min + Double-Check server-to-server**.
- **Painel Administrativo (`/admin` — `role: ADMIN` + e-mail verificado):**
  - Dashboard de métricas, gestão de pedidos e código de rastreio, gestão de cupons e personalização de banners da Home.
  - **Cadastro e edição completa de produtos:** suporte a **múltiplas cores no mesmo anúncio**, grade prática de tamanhos/estoque (`PP` a `OVERSIZED`) por cor, **upload múltiplo de fotos** (seleção em lote / arrastar e soltar, escolha de foto capa e vínculo de foto por cor) com **Signed Upload Cloudinary** em produção e **fallback local seguro com validação de Magic Bytes** em desenvolvimento.
- **LGPD:** Banner granular de consentimento de cookies persistido em `ConsentLog` com IP pseudonimizado (SHA-256).

---

## Como Rodar Localmente no WSL Ubuntu com Docker

No terminal do **WSL Ubuntu**, acesse a pasta do projeto e suba os containers:

```bash
cd "/mnt/d/_Projects/Chatuba Store/BGStore"
cp .env.example .env
docker compose up --build -d
```

Aplique as migrations e popule o banco inicial (admin, coleções, cupom `BEMVINDO10` e banner hero):

```bash
docker compose exec app npx prisma migrate dev
docker compose exec app npm run db:seed
```

### Serviços Disponíveis Localmente
- **Loja (Next.js):** http://localhost:3000
- **Painel Admin:** http://localhost:3000/admin *(seed: `admin@chatubastore.com.br` / `Chatuba@Admin2026!`)*
- **Mailpit (E-mails de verificação e recuperação):** http://localhost:8025
- **Healthcheck API:** http://localhost:3000/api/v1/health
- **PostgreSQL 16:** `localhost:5432`
- **Redis 7:** `localhost:6379`

---

## Qualidade e Testes Unitários

```bash
# Rodar todos os testes unitários (Vitest) dentro do container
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
2. Configurar `NODE_ENV=production` e `APP_URL=https://seudominio.com.br`.
3. Configurar PostgreSQL gerenciado (Neon/Supabase), Upstash Redis, Resend (`EMAIL_PROVIDER=resend`), Cloudflare Turnstile, Cloudinary, Mercado Pago (`MERCADOPAGO_ACCESS_TOKEN` e `MERCADOPAGO_WEBHOOK_SECRET`) e Melhor Envio.
4. Registrar o Webhook do Mercado Pago em `https://seudominio.com.br/api/v1/webhooks/mercadopago`.
5. Agendar cron a cada 5 minutos para `POST https://seudominio.com.br/api/v1/internal/cron/expire-orders` com header `Authorization: Bearer <INTERNAL_CRON_SECRET>`.
6. Alterar a senha inicial do usuário `ADMIN` após o primeiro deploy.
