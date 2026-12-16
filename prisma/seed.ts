import { BannerSlot, DiscountType, PrismaClient, UserRole } from "@prisma/client";
import argon2 from "argon2";

/**
 * Seed inicial idempotente da Chatuba Store.
 * Desenvolvedor: Luis "BG"
 */
const prisma = new PrismaClient();

async function main() {
  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? "admin@chatubastore.com.br")
    .trim()
    .toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "Chatuba@Admin2026!";

  const passwordHash = await argon2.hash(adminPassword, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      name: 'Luis "BG"',
      email: adminEmail,
      passwordHash,
      role: UserRole.ADMIN,
      emailVerified: new Date(),
      isActive: true,
    },
  });

  const collections = [
    {
      name: "Anime",
      slug: "anime",
      description: "Estampas inspiradas em estética cyberpunk, mangá e cultura pop japonesa.",
      isFeatured: true,
      displayOrder: 1,
    },
    {
      name: "Fotorrealismo",
      slug: "fotorrealismo",
      description: "Arte fotorrealista de alta definição impressa em malha pesada 240g/m².",
      isFeatured: true,
      displayOrder: 2,
    },
    {
      name: "Arte Autoral",
      slug: "arte-autoral",
      description: "Peças exclusivas criadas por artistas independentes em tiragem limitada.",
      isFeatured: true,
      displayOrder: 3,
    },
    {
      name: "Drops Limitados",
      slug: "drops-limitados",
      description: "Lançamentos numerados sem reposição.",
      isFeatured: false,
      displayOrder: 4,
    },
  ];

  for (const collection of collections) {
    await prisma.collection.upsert({
      where: { slug: collection.slug },
      update: {
        name: collection.name,
        description: collection.description,
        isFeatured: collection.isFeatured,
        displayOrder: collection.displayOrder,
      },
      create: collection,
    });
  }

  await prisma.coupon.upsert({
    where: { code: "BEMVINDO10" },
    update: {},
    create: {
      code: "BEMVINDO10",
      description: "10% OFF na primeira compra (teto de R$ 50,00)",
      discountType: DiscountType.PERCENTAGE,
      discountValue: 10,
      minOrderCents: 15000,
      maxDiscountCents: 5000,
      maxUses: 1000,
      maxUsesPerUser: 1,
      isActive: true,
    },
  });

  const existingHero = await prisma.storefrontBanner.findFirst({
    where: { slot: BannerSlot.HERO_PRIMARY },
  });

  if (!existingHero) {
    await prisma.storefrontBanner.create({
      data: {
        slot: BannerSlot.HERO_PRIMARY,
        title: "DROP 01 — NEO TOKYO STREET",
        subtitle:
          "Algodão pesado 240g/m², modelagem oversized e arte autoral em alta definição.",
        ctaLabel: "Explorar Catálogo",
        ctaUrl: "/catalogo",
        imageUrl: "https://res.cloudinary.com/demo/image/upload/v1/sample.jpg",
        imagePublicId: "chatuba/hero-drop-01",
        isActive: true,
        displayOrder: 1,
      },
    });
  }
}

main()
  .catch((error: unknown) => {
    console.error("Erro ao executar seed da Chatuba Store:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
