"use client";

import { CheckCircle2, ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert } from "@presentation/components/ui/alert";
import { Badge } from "@presentation/components/ui/badge";
import { Button } from "@presentation/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@presentation/components/ui/card";

interface MeUser {
  id: string;
  name: string;
  email: string;
  role: "CUSTOMER" | "ADMIN";
  emailVerified: string | null;
}

export default function SegurancaContaPage() {
  const router = useRouter();
  const [user, setUser] = useState<MeUser | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    async function loadMe() {
      const response = await fetch("/api/v1/auth/me", { cache: "no-store" });
      if (response.ok) {
        const data = (await response.json()) as { user: MeUser };
        setUser(data.user);
      }
    }
    void loadMe();
  }, []);

  async function handleRevokeAllSessions() {
    setRevoking(true);
    try {
      const response = await fetch("/api/v1/auth/logout-all", { method: "POST" });
      if (response.ok) {
        setMessage("Todas as sessões foram revogadas. Redirecionando para login...");
        setTimeout(() => {
          router.push("/login");
          router.refresh();
        }, 1200);
      }
    } finally {
      setRevoking(false);
    }
  }

  return (
    <div className="space-y-6">
      {message && <Alert variant="success">{message}</Alert>}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Dados da Conta Verificada</CardTitle>
          <CardDescription>
            Sessão protegida exclusivamente por cookies HttpOnly com rotação automática.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {user ? (
            <>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Nome</span>
                <strong className="text-foreground">{user.name}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">E-mail</span>
                <span className="flex items-center gap-2 font-semibold text-foreground">
                  {user.email}
                  {user.emailVerified && (
                    <Badge>
                      <CheckCircle2 className="mr-1 h-3 w-3" />
                      Verificado
                    </Badge>
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Perfil</span>
                <Badge variant="secondary">{user.role}</Badge>
              </div>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">Carregando informações da sessão...</p>
          )}
        </CardContent>
      </Card>

      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldAlert className="h-4 w-4 text-destructive" />
            Encerramento Global de Sessões
          </CardTitle>
          <CardDescription>
            Suspeita de acesso indevido ou esqueceu a conta aberta em outro aparelho? Revogue
            imediatamente todos os Refresh Tokens ativos no servidor.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            variant="destructive"
            disabled={revoking}
            onClick={handleRevokeAllSessions}
          >
            {revoking ? "Revogando..." : "Encerrar todas as sessões ativas"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
