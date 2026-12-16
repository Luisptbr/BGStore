import { NextResponse } from "next/server";
import { handleApiError } from "@infra/security/request-meta";
import { CepLookupService } from "@infra/shipping/cep-lookup.service";

interface RouteContext {
  params: Promise<{ zipCode: string }>;
}

/**
 * BFF server-side para preenchimento automático de endereço por CEP.
 * Mantém a CSP do navegador restrita a 'self'.
 * Desenvolvedor: Luis "BG"
 */
export async function GET(_request: Request, context: RouteContext) {
  try {
    const { zipCode } = await context.params;
    const service = new CepLookupService();
    const address = await service.lookup(zipCode);

    return NextResponse.json(
      { address },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, max-age=86400, stale-while-revalidate=3600",
        },
      },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
