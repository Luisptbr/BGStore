"use client";

import { Lock, MailWarning } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { TurnstileWidget } from "@presentation/components/security/turnstile-widget";
import { Alert } from "@presentation/components/ui/alert";
import { Button } from "@presentation/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@presentation/components/ui/card";
import { Input } from "@presentation/components/ui/input";
import { Label } from "@presentation/components/ui/label";
import { sanitizeRedirectPath } from "@presentation/lib/redirect";

interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const explicitRedirect = searchParams.get("redirect");
  const redirectTo = sanitizeRedirectPath(explicitRedirect, "/minha-conta/pedidos");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [turnstileRequired, setTurnstileRequired] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [unverifiedEmail, setUnverifiedEmail] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setUnverifiedEmail(false);

    if (turnstileRequired && !turnstileToken) {
      setErrorMessage("Complete a verificação anti-bot antes de continuar.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          ...(turnstileRequired ? { turnstileToken } : {}),
        }),
      });

      if (response.ok) {
        const payload = (await response.json()) as { user?: { role?: "CUSTOMER" | "ADMIN" } };
        const destination =
          !explicitRedirect && payload.user?.role === "ADMIN" ? "/admin" : redirectTo;
        router.push(destination);
        router.refresh();
        return;
      }

      const data = (await response.json()) as ApiErrorPayload;
      const code = data.error?.code;

      if (code === "EMAIL_NOT_VERIFIED") {
        setUnverifiedEmail(true);
      }

      if (code === "TURNSTILE_REQUIRED" || code === "TURNSTILE_FAILED") {
        setTurnstileRequired(true);
        setTurnstileResetKey((prev) => prev + 1);
      }

      setErrorMessage(data.error?.message ?? "Não foi possível realizar o login.");
    } catch {
      setErrorMessage("Falha de conexão. Verifique sua internet e tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-accent">
          <Lock className="h-3.5 w-3.5" />
          Acesso Seguro
        </div>
        <CardTitle>Entrar na Chatuba Store</CardTitle>
        <CardDescription>
          Acesse sua conta verificada para acompanhar pedidos e finalizar drops.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMessage && (
            <Alert variant={unverifiedEmail ? "warning" : "destructive"}>
              <p>{errorMessage}</p>
              {unverifiedEmail && (
                <Link
                  href={`/verificar-email?email=${encodeURIComponent(email)}`}
                  className="mt-2 inline-flex items-center gap-1.5 font-bold underline"
                >
                  <MailWarning className="h-4 w-4" />
                  Solicitar novo link de confirmação
                </Link>
              )}
            </Alert>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="login-email">E-mail</Label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@exemplo.com"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="login-password">Senha</Label>
              <Link
                href="/recuperar-senha"
                className="text-xs font-medium text-muted-foreground hover:text-accent"
              >
                Esqueceu a senha?
              </Link>
            </div>
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••"
            />
          </div>

          {turnstileRequired && (
            <TurnstileWidget
              action="login"
              onVerify={setTurnstileToken}
              resetKey={turnstileResetKey}
            />
          )}

          <Button type="submit" size="lg" className="w-full" disabled={loading}>
            {loading ? "Entrando..." : "Entrar"}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Ainda não tem conta?{" "}
          <Link href="/cadastro" className="font-semibold text-foreground hover:text-accent">
            Criar conta
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <main className="container flex min-h-[calc(100vh-14rem)] items-center justify-center py-12">
      <Suspense fallback={<div className="text-sm text-muted-foreground">Carregando...</div>}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
