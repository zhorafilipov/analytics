import { Injectable } from "@nestjs/common";
import type { RegistrationResult } from "@repo/shared";
import { prisma } from "../db.ts";
import { MemberRole } from "../generated/prisma/enums.ts";

interface CreateAccountInput {
  email: string;
  passwordHash: string;
}

@Injectable()
export class AccountsService {
  async createAccount(input: CreateAccountInput): Promise<RegistrationResult> {
    const email = input.email.trim().toLowerCase();

    return prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email, passwordHash: input.passwordHash },
        select: { id: true, email: true },
      });

      const organization = await tx.organization.create({
        data: {
          name: "Personal workspace",
          members: {
            create: { userId: user.id, role: MemberRole.OWNER },
          },
        },
        select: { id: true, name: true },
      });

      return { user, organization, role: MemberRole.OWNER };
    });
  }
}
