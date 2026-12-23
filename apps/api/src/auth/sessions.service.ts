import { Injectable, UnauthorizedException } from "@nestjs/common";
import type { AuthUser } from "@repo/shared";
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "../db.ts";

export const SESSION_COOKIE_NAME = "analytics_session";
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export type SessionUser = AuthUser;

function tokenHash(token: string | undefined) {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return undefined;
  return createHash("sha256").update(token).digest("hex");
}

@Injectable()
export class SessionsService {
  async create(userId: string, previousToken?: string) {
    const token = randomBytes(32).toString("base64url");
    const hash = createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
    const previousHash = tokenHash(previousToken);

    await prisma.$transaction(async (tx) => {
      await tx.session.create({ data: { userId, tokenHash: hash, expiresAt } });
      if (previousHash) {
        await tx.session.deleteMany({ where: { tokenHash: previousHash } });
      }
    });

    return { token, expiresAt };
  }

  async requireUser(token?: string): Promise<SessionUser> {
    const hash = tokenHash(token);
    if (!hash) throw new UnauthorizedException("Authentication required");

    const session = await prisma.session.findUnique({
      where: { tokenHash: hash },
      select: {
        expiresAt: true,
        user: { select: { id: true, email: true } },
      },
    });

    if (!session || session.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException("Authentication required");
    }

    return session.user;
  }

  async revoke(token?: string) {
    const hash = tokenHash(token);
    if (hash) {
      await prisma.session.deleteMany({ where: { tokenHash: hash } });
    }
  }
}
