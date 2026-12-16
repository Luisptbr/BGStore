import { NextResponse } from "next/server";
import { createCatalogUseCases } from "@infra/factories/catalog.factory";
import { handleApiError } from "@infra/security/request-meta";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const catalog = createCatalogUseCases();
    const collections = await catalog.catalogRepo.listActiveCollections();
    return NextResponse.json({ collections }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
