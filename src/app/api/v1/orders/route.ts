import { NextResponse, type NextRequest } from "next/server";
import { ListCustomerOrdersUseCase } from "@core/application/use-cases/orders/customer-orders.use-cases";
import { prisma } from "@infra/database/prisma";
import { PrismaCustomerOrderReadRepository } from "@infra/database/repositories/prisma-customer-orders.repository";
import { requireAuth } from "@infra/security/auth-guard";
import { handleApiError } from "@infra/security/request-meta";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth(request, { checkDatabase: true });
    const useCase = new ListCustomerOrdersUseCase(
      new PrismaCustomerOrderReadRepository(prisma),
    );
    const orders = await useCase.execute(session.userId);
    return NextResponse.json({ orders }, { status: 200 });
  } catch (error) {
    return handleApiError(error);
  }
}
