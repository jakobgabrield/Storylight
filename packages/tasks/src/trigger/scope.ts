import { AbortTaskRunError } from "@trigger.dev/sdk";
import { prisma } from "@storylight/database";
import type { Scope } from "@storylight/core";

export async function requireScope(scope: Scope): Promise<Scope> {
  const token = await prisma.apiToken.findFirst({
    where: { id: scope.tokenId, familyId: scope.familyId },
  });

  if (!token) {
    throw new AbortTaskRunError("Family scope does not match a token.");
  }

  return { familyId: token.familyId, tokenId: token.id };
}
