"use client";

import { Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { AddressRecord } from "@core/application/ports/checkout.ports";
import { Alert } from "@presentation/components/ui/alert";
import { Badge } from "@presentation/components/ui/badge";
import { Button } from "@presentation/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@presentation/components/ui/card";
import { Input } from "@presentation/components/ui/input";
import { Label } from "@presentation/components/ui/label";

export default function MeusEnderecosPage() {
  const [addresses, setAddresses] = useState<AddressRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [form, setForm] = useState({
    label: "Casa",
    recipient: "",
    zipCode: "",
    street: "",
    number: "",
    complement: "",
    neighborhood: "",
    city: "",
    state: "",
    isDefault: true,
  });

  const loadAddresses = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/v1/addresses", { cache: "no-store" });
      if (response.ok) {
        const data = (await response.json()) as { addresses: AddressRecord[] };
        setAddresses(data.addresses);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const response = await fetch("/api/v1/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });

    const data = (await response.json()) as {
      address?: AddressRecord;
      error?: { message?: string };
    };

    if (response.ok && data.address) {
      setForm({
        label: "Casa",
        recipient: "",
        zipCode: "",
        street: "",
        number: "",
        complement: "",
        neighborhood: "",
        city: "",
        state: "",
        isDefault: false,
      });
      await loadAddresses();
    } else {
      setErrorMessage(data.error?.message ?? "Não foi possível salvar o endereço.");
    }
  }

  async function handleDelete(addressId: string) {
    const response = await fetch(`/api/v1/addresses/${addressId}`, {
      method: "DELETE",
    });

    if (response.ok) {
      setAddresses((prev) => prev.filter((a) => a.id !== addressId));
    }
  }

  return (
    <div className="space-y-6">
      {errorMessage && <Alert variant="destructive">{errorMessage}</Alert>}

      <div className="grid gap-4 sm:grid-cols-2">
        {loading ? (
          <p className="text-sm text-muted-foreground">Carregando endereços...</p>
        ) : (
          addresses.map((addr) => (
            <Card key={addr.id}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div className="flex items-center gap-2">
                  <CardTitle className="text-sm">{addr.label}</CardTitle>
                  {addr.isDefault && <Badge>Padrão</Badge>}
                </div>
                <button
                  type="button"
                  aria-label="Remover endereço"
                  onClick={() => handleDelete(addr.id)}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </CardHeader>
              <CardContent className="space-y-1 text-xs text-muted-foreground">
                <p className="font-semibold text-foreground">{addr.recipient}</p>
                <p>
                  {addr.street}, {addr.number} {addr.complement ?? ""}
                </p>
                <p>
                  {addr.neighborhood} — {addr.city}/{addr.state}
                </p>
                <p>CEP: {addr.zipCode}</p>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Plus className="h-4 w-4 text-accent" />
            Adicionar Novo Endereço
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Apelido</Label>
              <Input
                required
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Destinatário</Label>
              <Input
                required
                value={form.recipient}
                onChange={(e) => setForm({ ...form, recipient: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>CEP</Label>
              <Input
                required
                maxLength={9}
                placeholder="01001-000"
                value={form.zipCode}
                onChange={(e) => setForm({ ...form, zipCode: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Rua / Avenida</Label>
              <Input
                required
                value={form.street}
                onChange={(e) => setForm({ ...form, street: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Número</Label>
              <Input
                required
                value={form.number}
                onChange={(e) => setForm({ ...form, number: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Complemento</Label>
              <Input
                value={form.complement}
                onChange={(e) => setForm({ ...form, complement: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>Bairro</Label>
              <Input
                required
                value={form.neighborhood}
                onChange={(e) => setForm({ ...form, neighborhood: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2 space-y-1">
                <Label>Cidade</Label>
                <Input
                  required
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>UF</Label>
                <Input
                  required
                  maxLength={2}
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value.toUpperCase() })}
                />
              </div>
            </div>
            <div className="sm:col-span-2">
              <Button type="submit">Cadastrar endereço</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
