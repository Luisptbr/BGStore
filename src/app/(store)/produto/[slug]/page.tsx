import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createCatalogUseCases } from "@infra/factories/catalog.factory";
import { ProductDetailClient } from "@presentation/components/store/product-detail-client";

export const dynamic = "force-dynamic";

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;

  try {
    const catalog = createCatalogUseCases();
    const product = await catalog.getProductDetail.execute(slug);
    return {
      title: product.name,
      description: product.shortDescription ?? product.description.slice(0, 155),
    };
  } catch {
    return {
      title: "Produto não encontrado",
    };
  }
}

export default async function ProdutoPage({ params }: ProductPageProps) {
  const { slug } = await params;

  let product = null;
  try {
    const catalog = createCatalogUseCases();
    product = await catalog.getProductDetail.execute(slug);
  } catch {
    notFound();
  }

  if (!product) {
    notFound();
  }

  return (
    <main className="container py-10">
      <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-xs text-muted-foreground">
        <Link href="/" className="hover:text-foreground">
          Início
        </Link>
        <span>/</span>
        <Link href="/catalogo" className="hover:text-foreground">
          Catálogo
        </Link>
        <span>/</span>
        <span className="text-foreground">{product.name}</span>
      </nav>

      <ProductDetailClient product={product} />
    </main>
  );
}
