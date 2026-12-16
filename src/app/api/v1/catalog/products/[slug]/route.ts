import { NextResponse } from "next/server";
import { createCatalogUseCases } from "@infra/factories/catalog.factory";
import { handleApiError } from "@infra/security/request-meta";

export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ slug: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { slug } = await context.params;
    const catalog = createCatalogUseCases();
    const product = await catalog.getProductDetail.execute(slug);

    return NextResponse.json({ product }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
