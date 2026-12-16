"use client";

import { CheckCircle2, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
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

interface ApiResponsePayload {
  message?: string;
  error?: {
    message?: string;
  };
}

export default function CadastroPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (password !== confirmPassword) {
      setErrorMessage("As senhas não conferem.");
      return;
    }

    if (!turnstileToken) {
      setErrorMessage("Complete a verificação anti-bot antes de concluir o cadastro.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          turnstileToken,
        }),
      });

      const data = (await response.json()) as ApiResponsePayload;

      if (response.ok) {
        setSuccessMessage(
          data.message ??
            "Cadastro iniciado! Verifique sua caixa de entrada para ativar sua conta.",
        );
        return;
      }

      setTurnstileResetKey((prev) => prev + 1);
      setErrorMessage(data.error?.message ?? "Não foi possível concluir o cadastro.");
    } catch {
      setErrorMessage("Falha de conexão. Tente novamente em instantes.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="container flex min-h-[calc(100vh-14rem)] items-center justify-center py-12">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Criar Conta</CardTitle>
          <CardDescription>
            Confirmação de e-mail obrigatória para proteger sua conta e liberar compras.
          </CardDescription>
        </CardHeader>

        <CardContent>
          {successMessage ? (
            <div className="space-y-4">
              <Alert variant="success" className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold">Verifique seu e-mail</p>
                  <p className="mt-1 text-xs leading-relaxed">{successMessage}</p>
                </div>
              </Alert>

              <p className="text-xs text-muted-foreground">
                O link de confirmação é de uso único e expira em 1 hora. Não encontrou? Confira a
                pasta de spam ou solicite um novo link.
              </p>

              <div className="flex flex-col gap-2">
                <Link
                  href={`/verificar-email?email=${encodeURIComponent(email)}`}
                  className="inline-flex h-10 items-center justify-center rounded-md border border-border text-xs font-bold uppercase tracking-wider hover:bg-secondary"
                >
                  Reenviar link de confirmação
                </Link>
                <Link
                  href="/login"
                  className="inline-flex h-10 items-center justify-center rounded-md bg-accent text-xs font-bold uppercase tracking-wider text-accent-foreground hover:bg-accent/90"
                >
                  Ir para Login
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMessage && (
                <Alert variant="destructive" className="flex items-start gap-2">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMessage}</span>
                </Alert>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="reg-name">Nome completo</Label>
                <Input
                  id="reg-name"
                  required
                  minLength={2}
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Seu nome"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-email">E-mail</Label>
                <Input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@exemplo.com"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-password">Senha forte</Label>
                <Input
                  id="reg-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={10}
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mín. 10 caracteres"
                />
                <p className="text-[11px] text-muted-foreground">
                  Use ao menos 10 caracteres com maiúscula, minúscula, número e símbolo.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="reg-confirm">Confirmar senha</Label>
                <Input
                  id="reg-confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repita sua senha"
                />
              </div>

              <TurnstileWidget
                action="register"
                onVerify={setTurnstileToken}
                resetKey={turnstileResetKey}
              />

              <Button type="submit" size="lg" className="w-full" disabled={loading}>
                {loading ? "Criando conta..." : "Criar conta"}
              </Button>
            </form>
          )}

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Já possui conta?{" "}
            <Link href="/login" className="font-semibold text-foreground hover:text-accent">
              Entrar
            </Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
