import { PrismaClient } from "@prisma/client";

export * from "@prisma/client";

const globalForPrisma = globalThis as { storylightPrisma?: PrismaClient };

export const prisma = globalForPrisma.storylightPrisma ?? new PrismaClient();

globalForPrisma.storylightPrisma = prisma;
