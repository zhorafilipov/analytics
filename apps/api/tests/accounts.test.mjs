import "reflect-metadata";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { test } from "node:test";
import { NestFactory } from "@nestjs/core";
import { AccountsService } from "../dist/accounts/accounts.service.js";
import { AppModule } from "../dist/app.module.js";
import { prisma } from "../dist/db.js";

test("Account registration creates one personal organization and OWNER membership", async (t) => {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
  });
  const accounts = app.get(AccountsService);
  const fixtures = [];
  const email = `account-test-${randomUUID()}@example.test`;

  t.after(async () => {
    try {
      await prisma.$transaction([
        prisma.organization.deleteMany({
          where: { id: { in: fixtures.map((item) => item.organization.id) } },
        }),
        prisma.user.deleteMany({
          where: {
            OR: [
              { email },
              { id: { in: fixtures.map((item) => item.user.id) } },
            ],
          },
        }),
      ]);
    } finally {
      await app.close();
    }
  });

  const passwordHash = "synthetic-password-hash";
  const orphanedOrganizations = { members: { none: {} } };
  const orphanCount = await prisma.organization.count({
    where: orphanedOrganizations,
  });

  const registrations = await Promise.allSettled([
    accounts.createAccount({ email, passwordHash }),
    accounts.createAccount({ email: ` ${email.toUpperCase()} `, passwordHash }),
  ]);

  for (const result of registrations) {
    if (result.status === "fulfilled") fixtures.push(result.value);
  }

  assert.equal(fixtures.length, 1);
  const rejected = registrations.find((result) => result.status === "rejected");
  assert.equal(rejected?.reason.code, "P2002");
  assert.equal(
    await prisma.organization.count({ where: orphanedOrganizations }),
    orphanCount,
  );

  const account = fixtures[0];
  assert.equal(account.user.email, email);
  assert.equal(account.role, "OWNER");
  assert.equal(account.organization.name, "Personal workspace");
  assert.equal("passwordHash" in account.user, false);

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: account.user.id },
    include: { memberships: true },
  });
  assert.equal(user.passwordHash, passwordHash);
  assert.equal(user.memberships.length, 1);
  assert.equal(user.memberships[0].organizationId, account.organization.id);
  assert.equal(user.memberships[0].role, "OWNER");

  await assert.rejects(
    () =>
      prisma.member.create({
        data: {
          userId: account.user.id,
          organizationId: account.organization.id,
          role: "OWNER",
        },
      }),
    { code: "P2002" },
  );

  const projectData = {
    name: "Synthetic project",
    publicKey: randomUUID(),
    organizationId: account.organization.id,
  };
  const project = await prisma.project.create({ data: projectData });
  assert.equal(project.organizationId, account.organization.id);
  await assert.rejects(() => prisma.project.create({ data: projectData }), {
    code: "P2002",
  });

  const sessionData = {
    userId: account.user.id,
    tokenHash: createHash("sha256").update(randomUUID()).digest("hex"),
    expiresAt: new Date(Date.now() + 60_000),
  };
  const session = await prisma.session.create({ data: sessionData });
  assert.equal(session.userId, account.user.id);
  assert.deepEqual(session.expiresAt, sessionData.expiresAt);
  await assert.rejects(() => prisma.session.create({ data: sessionData }), {
    code: "P2002",
  });
});
