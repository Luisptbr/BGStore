import {
  GetProductDetailUseCase,
  GetStorefrontHomeUseCase,
  ListCatalogProductsUseCase,
} from "@core/application/use-cases/catalog/catalog.use-cases";
import { prisma } from "@infra/database/prisma";
import {
  PrismaCatalogRepository,
  PrismaStorefrontRepository,
} from "@infra/database/repositories/prisma-catalog.repository";

/**
 * Composition Root do módulo de Catálogo e Vitrine Pública.
 * Desenvolvedor: Luis "BG"
 */
export function createCatalogUseCases() {
  const catalogRepo = new PrismaCatalogRepository(prisma);
  const storefrontRepo = new PrismaStorefrontRepository(prisma);

  return {
    catalogRepo,
    listProducts: new ListCatalogProductsUseCase(catalogRepo),
    getProductDetail: new GetProductDetailUseCase(catalogRepo),
    getStorefrontHome: new GetStorefrontHomeUseCase(catalogRepo, storefrontRepo),
  };
}
