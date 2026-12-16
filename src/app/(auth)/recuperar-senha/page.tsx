"use client";

import { CheckCircle2, KeyRound } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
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

interface ApiPayload {
  message?: string;
  error?: { message?: string };
}

function PasswordResetContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [email, setEmail] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleRequestReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!turnstileToken) {
      setErrorMessage("Complete a verificação anti-bot para continuar.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/v1/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, turnstileToken }),
      });

      const data = (await response.json()) as ApiPayload;
      setTurnstileResetKey((prev) => prev + 1);

      if (response.ok) {
        setSuccessMessage(
          data.message ??
            "Se o e-mail estiver cadastrado, enviamos instruções válidas por 15 minutos.",
        );
      } else {
        setErrorMessage(data.error?.message ?? "Não foi possível enviar o link.");
      }
    } catch {
      setErrorMessage("Falha de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (newPassword !== confirmPassword) {
      setErrorMessage("As senhas não conferem.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/v1/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });

      const data = (await response.json()) as ApiPayload;

      if (response.ok) {
        setSuccessMessage(
          data.message ?? "Senha redefinida com sucesso! Faça login com sua nova senha.",
        );
      } else {
        setErrorMessage(data.error?.message ?? "Link inválido, já utilizado ou expirado.");
      }
    } catch {
      setErrorMessage("Falha de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-accent">
          <KeyRound className="h-4 w-4" />
          Segurança da Conta
        </div>
        <CardTitle>{token ? "Definir Nova Senha" : "Recuperar Senha"}</CardTitle>
        <CardDescription>
          {token
            ? "Escolha uma senha forte. Todas as sessões anteriores serão encerradas."
            : "Enviaremos um link de uso único válido por 15 minutos."}
        </CardDescription>
      </CardHeader>

      <CardContent>
        {successMessage ? (
          <div className="space-y-4">
            <Alert variant="success" className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
              <span>{successMessage}</span>
            </Alert>
            <Link
              href="/login"
              className="inline-flex h-10 w-full items-center justify-center rounded-md bg-accent text-xs font-bold uppercase tracking-wider text-accent-foreground hover:bg-accent/90"
            >
              Voltar para Login
            </Link>
          </div>
        ) : token ? (
          <form onSubmit={handleResetPassword} className="space-y-4">
            {errorMessage && <Alert variant="destructive">{errorMessage}</Alert>}

            <div className="space-y-1.5">
              <Label htmlFor="reset-password">Nova senha</Label>
              <Input
                id="reset-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={10}
                maxLength={128}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mín. 10 caracteres"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reset-confirm">Confirmar nova senha</Label>
              <Input
                id="reset-confirm"
                type="password"
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repita a nova senha"
              />
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={loading}>
              {loading ? "Salvando..." : "Redefinir senha"}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleRequestReset} className="space-y-4">
            {errorMessage && <Alert variant="destructive">{errorMessage}</Alert>}

            <div className="space-y-1.5">
              <Label htmlFor="forgot-email">E-mail cadastrado</Label>
              <Input
                id="forgot-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com"
              />
            </div>

            <TurnstileWidget
              action="forgot-password"
              onVerify={setTurnstileToken}
              resetKey={turnstileResetKey}
            />

            <Button type="submit" size="lg" className="w-full" disabled={loading}>
              {loading ? "Enviando..." : "Enviar link de recuperação"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export default function RecuperarSenhaPage() {
  return (
    <main className="container flex min-h-[calc(100vh-14rem)] items-center justify-center py-12">
      <Suspense fallback={<div className="text-sm text-muted-foreground">Carregando...</div>}>
        <PasswordResetContent />
      </Suspense>
    </main>
  );
}
