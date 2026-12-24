import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import request from "supertest";

// Match session cookie settings to the temporary loopback HTTP server.
process.env.API_ORIGIN = "http://127.0.0.1";

const { createApp } = await import("../dist/create-app.js");
const { prisma } = await import("../dist/db.js");
const { config } = await import("../dist/config.js");
const { CSRF_HEADER_NAME, CSRF_HEADER_VALUE } =
  await import("../dist/auth/csrf.guard.js");
const { EVENT_KEY_HEADER, EVENT_LIMITS } =
  await import("../dist/events/events.contract.js");

const csrfHeaders = {
  Origin: config.webOrigin,
  [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
};
const sdkOrigin = "https://synthetic-sdk.example.test";

test("Sprint 03 acceptance: browser events, project key boundaries and request limits", async (t) => {
  const credentials = {
    email: `sprint03-${randomUUID()}@example.test`,
    password: "synthetic acceptance password 2026",
  };
  const app = await createApp();
  t.after(async () => {
    try {
      await prisma.$transaction([
        prisma.organization.deleteMany({
          where: {
            members: {
              some: { role: "OWNER", user: { email: credentials.email } },
            },
          },
        }),
        prisma.user.deleteMany({ where: { email: credentials.email } }),
      ]);
    } finally {
      await app.close();
    }
  });
  await app.listen(0, "127.0.0.1");
  const server = app.getHttpServer();
  const owner = request.agent(server);

  const registration = await owner
    .post("/auth/register")
    .set(csrfHeaders)
    .send(credentials)
    .expect(201);
  await owner
    .post("/auth/login")
    .set(csrfHeaders)
    .send(credentials)
    .expect(200);
  async function createProject(name) {
    const response = await owner
      .post("/projects")
      .set(csrfHeaders)
      .send({ organizationId: registration.body.organization.id, name })
      .expect(201);
    assert.match(response.body.publicKey, /^pk_[A-Za-z0-9_-]{43}$/);
    return response.body;
  }
  const project = await createProject("Acceptance website");
  const limitedProject = await createProject("Acceptance limit website");

  const pageView = {
    eventId: randomUUID(),
    name: "page_view",
    visitorId: randomUUID(),
    sessionId: randomUUID(),
    path: "/pricing",
    occurredAt: new Date().toISOString(),
  };
  const signup = {
    ...pageView,
    eventId: randomUUID(),
    name: "signup",
    path: "/signup",
    properties: { source: "pricing", completed: true },
  };

  function submit(publicKey, event) {
    const submission = request(server)
      .post("/events")
      .set("Origin", sdkOrigin)
      .set("Content-Type", "application/json");
    if (publicKey !== undefined) submission.set(EVENT_KEY_HEADER, publicKey);
    return submission.send(event);
  }

  async function assertStored(projectId, event) {
    const record = await prisma.event.findUniqueOrThrow({
      where: { projectId_eventId: { projectId, eventId: event.eventId } },
    });
    assert.deepEqual(record, {
      projectId,
      ...event,
      occurredAt: new Date(event.occurredAt),
      properties: event.properties ?? null,
    });
  }

  await t.test(
    "Preflight, page_view and signup persist once per project",
    async () => {
      const preflight = await request(server)
        .options("/events")
        .set({
          Origin: sdkOrigin,
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": `content-type,${EVENT_KEY_HEADER}`,
        })
        .expect(204);
      assert.equal(preflight.headers["access-control-allow-origin"], "*");
      assert.equal(
        preflight.headers["access-control-allow-credentials"],
        undefined,
      );
      assert.match(
        preflight.headers["access-control-allow-headers"],
        /x-project-key/i,
      );

      const attempts = await Promise.all([
        submit(project.publicKey, pageView),
        submit(project.publicKey, pageView),
      ]);
      assert.deepEqual(
        attempts.map((response) => response.status).sort(),
        [200, 201],
      );
      for (const response of attempts) {
        assert.deepEqual(response.body, {
          eventId: pageView.eventId,
          status: response.status === 201 ? "stored" : "duplicate",
        });
        assert.equal(response.headers["access-control-allow-origin"], "*");
        assert.equal(
          response.headers["access-control-allow-credentials"],
          undefined,
        );
        assert.equal(response.headers["set-cookie"], undefined);
      }
      await submit(project.publicKey, signup)
        .expect(201)
        .expect({ eventId: signup.eventId, status: "stored" });
      await assertStored(project.id, pageView);
      await assertStored(project.id, signup);
      assert.equal(
        await prisma.event.count({ where: { projectId: project.id } }),
        2,
      );
    },
  );

  await t.test(
    "Invalid keys, oversized bodies and public-key reads are rejected",
    async () => {
      const rejectedEvent = { ...signup, eventId: randomUUID() };
      await submit(undefined, rejectedEvent).expect(401);
      await submit("invalid", rejectedEvent).expect(401);
      await submit(
        `pk_${randomBytes(32).toString("base64url")}`,
        rejectedEvent,
      ).expect(401);
      const json = JSON.stringify(rejectedEvent);
      const oversized =
        json + " ".repeat(EVENT_LIMITS.bodyBytes - Buffer.byteLength(json) + 1);
      await submit(project.publicKey, oversized).expect(413);
      assert.equal(
        await prisma.event.count({
          where: { eventId: rejectedEvent.eventId, projectId: project.id },
        }),
        0,
      );

      for (const path of [
        "/auth/me",
        "/organizations",
        "/projects",
        `/projects/${project.id}`,
      ]) {
        await request(server)
          .get(path)
          .set(EVENT_KEY_HEADER, project.publicKey)
          .expect(401);
      }
      await request(server)
        .get(`/projects/${project.id}`)
        .set("Authorization", `Bearer ${project.publicKey}`)
        .expect(401);
      await request(server)
        .get("/events")
        .set(EVENT_KEY_HEADER, project.publicKey)
        .expect(404);
      assert.equal(
        await prisma.event.count({ where: { projectId: project.id } }),
        2,
      );
    },
  );

  await t.test(
    "Owner key rotation revokes the old key and accepts the replacement",
    async () => {
      const rotation = await owner
        .post(`/projects/${project.id}/rotate-key`)
        .set(csrfHeaders)
        .expect(200);
      assert.equal(rotation.body.id, project.id);
      assert.notEqual(rotation.body.publicKey, project.publicKey);
      const newEvent = { ...pageView, eventId: randomUUID() };
      await submit(project.publicKey, newEvent).expect(401);
      assert.equal(
        await prisma.event.count({ where: { projectId: project.id } }),
        2,
      );
      project.publicKey = rotation.body.publicKey;
      await submit(project.publicKey, newEvent)
        .expect(201)
        .expect({ eventId: newEvent.eventId, status: "stored" });
      await assertStored(project.id, newEvent);
    },
  );

  await t.test(
    "Rate limit rejects excess requests and leaves other projects unaffected",
    async () => {
      await submit(limitedProject.publicKey, pageView).expect(201);
      for (let index = 1; index < EVENT_LIMITS.requestsPerWindow; index += 1) {
        await submit(limitedProject.publicKey, pageView).expect(200);
      }
      const limitedEvent = { ...signup, eventId: randomUUID() };
      const response = await submit(
        limitedProject.publicKey,
        limitedEvent,
      ).expect(429);
      const retryAfter = Number(response.headers["retry-after"]);
      assert.ok(
        Number.isInteger(retryAfter) &&
          retryAfter > 0 &&
          retryAfter <= EVENT_LIMITS.rateWindowMs / 1000,
      );
      assert.equal(response.headers["access-control-allow-origin"], "*");
      assert.match(
        response.headers["access-control-expose-headers"],
        /retry-after/i,
      );
      assert.equal(
        await prisma.event.count({ where: { projectId: limitedProject.id } }),
        1,
      );
      await assertStored(limitedProject.id, pageView);
      await submit(project.publicKey, limitedEvent).expect(201);
      await assertStored(project.id, limitedEvent);
      assert.equal(
        await prisma.event.count({ where: { projectId: project.id } }),
        4,
      );
    },
  );
});
