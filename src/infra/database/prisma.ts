import { PrismaClient } from "@prisma/client";

/**
 * Singleton do PrismaClient para evitar vazamento de conexões em desenvolvimento (HMR).
 * Desenvolvedor: Luis "BG"
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

globalForPrisma.prisma = prisma;
