import { AdminUseCases } from "@core/application/use-cases/admin/admin.use-cases";
import { getServerEnv } from "@infra/config/env";
import { prisma } from "@infra/database/prisma";
import { PrismaAdminRepository } from "@infra/database/repositories/prisma-admin.repository";
import { PrismaAuditLogRepository } from "@infra/database/repositories/prisma-auth.repositories";
import { CloudinaryService } from "@infra/storage/cloudinary.service";

/**
 * Composition Root do Painel Administrativo.
 * Desenvolvedor: Luis "BG"
 */
export function createAdminServices() {
  const env = getServerEnv();
  const adminRepo = new PrismaAdminRepository(prisma);
  const auditLogRepo = new PrismaAuditLogRepository(prisma);

  const cloudinary = new CloudinaryService({
    cloudName: process.env.CLOUDINARY_CLOUD_NAME ?? "",
    apiKey: process.env.CLOUDINARY_API_KEY ?? "",
    apiSecret: process.env.CLOUDINARY_API_SECRET ?? "",
  });

  return {
    env,
    cloudinary,
    adminUseCases: new AdminUseCases(adminRepo, auditLogRepo),
  };
}
