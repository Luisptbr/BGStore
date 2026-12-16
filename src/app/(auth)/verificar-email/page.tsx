"use client";

import { CheckCircle2, MailCheck, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";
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

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const initialEmail = searchParams.get("email") ?? "";

  const [verifying, setVerifying] = useState(Boolean(token));
  const [verifiedMessage, setVerifiedMessage] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [email, setEmail] = useState(initialEmail);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);

  const hasSubmittedTokenRef = useRef(false);

  useEffect(() => {
    if (!token || hasSubmittedTokenRef.current) {
      return;
    }

    hasSubmittedTokenRef.current = true;

    async function confirmToken() {
      setVerifying(true);
      try {
        const response = await fetch("/api/v1/auth/verify-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });

        const data = (await response.json()) as ApiPayload;

        if (response.ok) {
          setVerifiedMessage(
            data.message ?? "E-mail confirmado com sucesso! Agora você já pode fazer login.",
          );
        } else {
          setVerifyError(
            data.error?.message ?? "Este link é inválido, já foi usado ou expirou.",
          );
        }
      } catch {
        setVerifyError("Erro de conexão ao validar o link. Tente novamente.");
      } finally {
        setVerifying(false);
      }
    }

    void confirmToken();
  }, [token]);

  async function handleResend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResendError(null);
    setResendMessage(null);

    if (!turnstileToken) {
      setResendError("Complete a verificação anti-bot antes de solicitar um novo link.");
      return;
    }

    setResending(true);
    try {
      const response = await fetch("/api/v1/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, turnstileToken }),
      });

      const data = (await response.json()) as ApiPayload;
      setTurnstileResetKey((prev) => prev + 1);

      if (response.ok) {
        setResendMessage(
          data.message ?? "Se houver conta pendente, enviamos um novo link de confirmação.",
        );
      } else {
        setResendError(data.error?.message ?? "Não foi possível reenviar o link agora.");
      }
    } catch {
      setResendError("Falha de conexão. Tente novamente.");
    } finally {
      setResending(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-accent">
          <MailCheck className="h-4 w-4" />
          Ativação de Conta
        </div>
        <CardTitle>Confirmar E-mail</CardTitle>
        <CardDescription>
          Sua conta precisa estar verificada para iniciar sessão e finalizar compras.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        {verifying && (
          <Alert>Validando seu link criptográfico de confirmação...</Alert>
        )}

        {verifiedMessage && (
          <div className="space-y-4">
            <Alert variant="success" className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
              <span>{verifiedMessage}</span>
            </Alert>
            <Link
              href="/login"
              className="inline-flex h-11 w-full items-center justify-center rounded-md bg-accent text-xs font-bold uppercase tracking-wider text-accent-foreground hover:bg-accent/90"
            >
              Entrar na minha conta
            </Link>
          </div>
        )}

        {verifyError && (
          <Alert variant="destructive" className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{verifyError}</span>
          </Alert>
        )}

        {!verifiedMessage && (
          <form onSubmit={handleResend} className="space-y-4 border-t border-border pt-5">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                Solicitar novo link de confirmação
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Ao gerar um novo link, todos os links anteriores serão revogados imediatamente.
              </p>
            </div>

            {resendMessage && <Alert variant="success">{resendMessage}</Alert>}
            {resendError && <Alert variant="destructive">{resendError}</Alert>}

            <div className="space-y-1.5">
              <Label htmlFor="resend-email">E-mail da conta</Label>
              <Input
                id="resend-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com"
              />
            </div>

            <TurnstileWidget
              action="resend-verification"
              onVerify={setTurnstileToken}
              resetKey={turnstileResetKey}
            />

            <Button type="submit" size="lg" className="w-full" disabled={resending}>
              {resending ? "Enviando novo link..." : "Enviar novo link"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export default function VerificarEmailPage() {
  return (
    <main className="container flex min-h-[calc(100vh-14rem)] items-center justify-center py-12">
      <Suspense fallback={<div className="text-sm text-muted-foreground">Carregando...</div>}>
        <VerifyEmailContent />
      </Suspense>
    </main>
  );
}
