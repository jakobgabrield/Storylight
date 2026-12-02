import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@storylight/database";

export type Scope = {
  familyId: string;
  tokenId: string;
};

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function newApiToken() {
  return randomBytes(24).toString("hex");
}

export async function scopeFromToken(token: string): Promise<Scope> {
  const trimmed = token.trim();

  if (!trimmed) {
    throw new Error("STORYLIGHT_API_TOKEN is required.");
  }

  const row = await prisma.apiToken.findUnique({
    where: { tokenHash: hashToken(trimmed) },
  });

  if (!row) {
    throw new Error("API token does not match a family.");
  }

  return { familyId: row.familyId, tokenId: row.id };
}
