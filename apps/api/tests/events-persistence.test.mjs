import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../dist/app.module.js";
import { prisma } from "../dist/db.js";
import { EventRepository } from "../dist/events/event.repository.js";

test("Event persistence is project-scoped, time-filtered and atomic on retries", async (t) => {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
  });
  const repository = app.get(EventRepository);
  const organizationId = randomUUID();
  t.after(async () => {
    try {
      await prisma.organization.deleteMany({ where: { id: organizationId } });
    } finally {
      await app.close();
    }
  });

  const organization = await prisma.organization.create({
    data: {
      id: organizationId,
      name: "Synthetic event test",
      projects: {
        create: [
          { name: "Project A", publicKey: randomUUID() },
          { name: "Project B", publicKey: randomUUID() },
        ],
      },
    },
    include: { projects: true },
  });
  const [first, second] = organization.projects;
  const from = new Date("2026-01-01T12:00:00.000Z");
  const to = new Date("2026-01-01T13:00:00.000Z");
  const pageView = {
    eventId: randomUUID(),
    name: "page_view",
    visitorId: randomUUID(),
    sessionId: randomUUID(),
    path: "/pricing",
    occurredAt: from.toISOString(),
    properties: {
      source: "navigation",
      returning: false,
      count: 2,
      optional: null,
    },
  };
  const signup = {
    eventId: randomUUID(),
    name: "signup",
    visitorId: pageView.visitorId,
    sessionId: pageView.sessionId,
    path: "/signup",
    occurredAt: "2026-01-01T12:05:00.123Z",
  };

  const attempts = await Promise.all([
    repository.insert(first.id, pageView),
    repository.insert(first.id, pageView),
  ]);
  assert.deepEqual(attempts.sort(), [false, true]);
  assert.equal(
    await repository.insert(first.id, { ...pageView, name: "changed" }),
    false,
  );
  assert.equal(await repository.insert(second.id, pageView), true);
  assert.equal(await repository.insert(first.id, signup), true);
  assert.equal(
    await repository.insert(first.id, {
      ...signup,
      eventId: randomUUID(),
      occurredAt: to.toISOString(),
    }),
    true,
  );
  assert.equal(
    await repository.insert(first.id, {
      ...signup,
      eventId: randomUUID(),
      occurredAt: "2026-01-01T11:59:59.999Z",
    }),
    true,
  );

  assert.deepEqual(await repository.findByTimeRange(first.id, from, to), [
    pageView,
    signup,
  ]);
  assert.deepEqual(await repository.findByTimeRange(second.id, from, to), [
    pageView,
  ]);
  assert.deepEqual(
    await repository.findByTimeRange(randomUUID(), from, to),
    [],
  );
  assert.equal(
    await prisma.event.count({
      where: { projectId: first.id, eventId: pageView.eventId },
    }),
    1,
  );
  await assert.rejects(() => repository.insert(randomUUID(), signup), {
    code: "P2003",
  });

  await prisma.project.delete({ where: { id: first.id } });
  assert.equal(await prisma.event.count({ where: { projectId: first.id } }), 0);
  assert.deepEqual(await repository.findByTimeRange(second.id, from, to), [
    pageView,
  ]);
});
