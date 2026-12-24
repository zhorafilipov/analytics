import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import { createApp } from "../dist/create-app.js";
import { prisma } from "../dist/db.js";
import { EventProjectService } from "../dist/events/event-project.service.js";
import { EventRepository } from "../dist/events/event.repository.js";
import { EventRateLimiter } from "../dist/events/event-rate-limiter.js";
import {
  EVENT_KEY_HEADER,
  EVENT_LIMITS,
  PROJECT_KEY_SECURITY_SCHEME,
} from "../dist/events/events.contract.js";

test("POST /events validates, persists and acknowledges events with project-scoped limits", async (t) => {
  const app = await createApp();
  const organizationId = randomUUID();
  t.after(async () => {
    try {
      await prisma.organization.deleteMany({ where: { id: organizationId } });
    } finally {
      await app.close();
    }
  });
  await app.init();
  const server = app.getHttpAdapter().getInstance();
  await server.ready();

  const docs = await server.inject({ method: "GET", url: "/docs-json" });
  assert.equal(docs.statusCode, 200);
  const document = docs.json();
  const operation = document.paths["/events"].post;
  const security =
    document.components.securitySchemes[PROJECT_KEY_SECURITY_SCHEME];
  assert.equal(security.type, "apiKey");
  assert.equal(security.in, "header");
  assert.equal(security.name, EVENT_KEY_HEADER);
  assert.deepEqual(operation.security, [{ [PROJECT_KEY_SECURITY_SCHEME]: [] }]);

  const body = operation.requestBody.content["application/json"];
  assert.equal(operation.requestBody.required, true);
  assert.equal(body.schema.$ref, "#/components/schemas/EventInputDto");
  const schema = document.components.schemas.EventInputDto;
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual([...schema.required].sort(), [
    "eventId",
    "name",
    "occurredAt",
    "path",
    "sessionId",
    "visitorId",
  ]);
  for (const field of ["eventId", "visitorId", "sessionId"]) {
    assert.equal(schema.properties[field].type, "string");
    assert.equal(schema.properties[field].format, "uuid");
  }
  assert.equal(schema.properties.name.maxLength, EVENT_LIMITS.nameLength);
  assert.equal(schema.properties.path.maxLength, EVENT_LIMITS.pathLength);
  assert.equal(schema.properties.path.pattern, "^/[^?#]*$");
  assert.equal(schema.properties.occurredAt.format, "date-time");
  assert.equal(schema.properties.occurredAt.pattern, "Z$");
  assert.equal(
    schema.properties.properties.maxProperties,
    EVENT_LIMITS.propertyCount,
  );
  assert.deepEqual(schema.properties.properties.additionalProperties.oneOf, [
    {
      type: "string",
      maxLength: EVENT_LIMITS.propertyStringLength,
      nullable: true,
    },
    { type: "number" },
    { type: "boolean" },
  ]);
  assert.equal(body.examples.page_view.value.name, "page_view");
  assert.equal(body.examples.signup.value.name, "signup");

  for (const status of [
    "200",
    "201",
    "400",
    "401",
    "413",
    "415",
    "429",
    "503",
  ]) {
    assert.ok(operation.responses[status], `Expected response ${status}`);
  }
  assert.equal(
    operation.responses["201"].content["application/json"].schema.$ref,
    "#/components/schemas/StoredEventReceiptDto",
  );
  assert.equal(
    operation.responses["200"].content["application/json"].schema.$ref,
    "#/components/schemas/DuplicateEventReceiptDto",
  );
  assert.deepEqual(
    document.components.schemas.StoredEventReceiptDto.properties.status.enum,
    ["stored"],
  );
  assert.deepEqual(
    document.components.schemas.DuplicateEventReceiptDto.properties.status.enum,
    ["duplicate"],
  );
  assert.equal(operation.responses["501"], undefined);
  assert.equal(
    operation.responses["429"].headers["Retry-After"].schema.type,
    "integer",
  );

  const publicKey = `pk_${randomBytes(32).toString("base64url")}`;
  const otherKey = `pk_${randomBytes(32).toString("base64url")}`;
  const organization = await prisma.organization.create({
    data: {
      id: organizationId,
      name: "Synthetic validation test",
      projects: {
        create: [
          { name: "First", publicKey },
          { name: "Second", publicKey: otherKey },
        ],
      },
    },
    include: { projects: true },
  });
  const project = organization.projects.find(
    (item) => item.publicKey === publicKey,
  );
  const otherProject = organization.projects.find(
    (item) => item.publicKey === otherKey,
  );
  const resolver = app.get(EventProjectService);
  assert.equal(await resolver.resolveProjectId(publicKey), project.id);
  assert.equal(await resolver.resolveProjectId(otherKey), otherProject.id);
  const origin = "https://sdk-client.example.test";
  const headers = { [EVENT_KEY_HEADER]: publicKey, origin };
  const payload = {
    ...body.examples.page_view.value,
    occurredAt: new Date().toISOString(),
  };
  async function submit(value, requestHeaders = headers) {
    return server.inject({
      method: "POST",
      url: "/events",
      headers: requestHeaders,
      payload: value,
    });
  }
  const preflightHeaders = {
    origin,
    "access-control-request-method": "POST",
    "access-control-request-headers": `content-type,${EVENT_KEY_HEADER}`,
  };
  const preflight = await server.inject({
    method: "OPTIONS",
    url: "/events",
    headers: preflightHeaders,
  });
  assert.equal(preflight.statusCode, 204);
  assert.equal(preflight.headers["access-control-allow-origin"], "*");
  assert.equal(
    preflight.headers["access-control-allow-credentials"],
    undefined,
  );
  assert.match(
    preflight.headers["access-control-allow-headers"],
    /x-project-key/i,
  );
  assert.match(
    preflight.headers["access-control-allow-headers"],
    /content-type/i,
  );
  const managementPreflight = await server.inject({
    method: "OPTIONS",
    url: "/auth/register",
    headers: preflightHeaders,
  });
  assert.equal(
    managementPreflight.headers["access-control-allow-origin"],
    undefined,
  );

  for (const example of Object.values(body.examples)) {
    const event = {
      ...example.value,
      occurredAt: new Date().toISOString(),
    };
    const response = await submit(event);
    assert.equal(response.statusCode, 201);
    assert.deepEqual(response.json(), {
      eventId: event.eventId,
      status: "stored",
    });
    assert.equal(response.headers["access-control-allow-origin"], "*");
    assert.equal(
      response.headers["access-control-allow-credentials"],
      undefined,
    );
    const stored = await prisma.event.findUniqueOrThrow({
      where: {
        projectId_eventId: { projectId: project.id, eventId: event.eventId },
      },
    });
    assert.equal(stored.name, event.name);
    assert.equal(stored.occurredAt.toISOString(), event.occurredAt);
    assert.deepEqual(stored.properties, event.properties ?? null);
  }
  const duplicate = await submit({ ...payload, name: "changed" });
  assert.equal(duplicate.statusCode, 200);
  assert.deepEqual(duplicate.json(), {
    eventId: payload.eventId,
    status: "duplicate",
  });
  assert.equal(
    (
      await prisma.event.findUniqueOrThrow({
        where: {
          projectId_eventId: {
            projectId: project.id,
            eventId: payload.eventId,
          },
        },
      })
    ).name,
    payload.name,
  );

  for (const invalidKey of [
    undefined,
    "wrong",
    `pk_${randomBytes(32).toString("base64url")}`,
    [publicKey, otherKey],
  ]) {
    const response = await submit(
      payload,
      invalidKey === undefined ? {} : { [EVENT_KEY_HEADER]: invalidKey },
    );
    assert.equal(response.statusCode, 401);
  }

  const invalidBodies = [
    [],
    {},
    { ...payload, projectId: project.id },
    { ...payload, eventId: "bad" },
    { ...payload, visitorId: 123 },
    { ...payload, sessionId: null },
    { ...payload, name: " " },
    { ...payload, name: "a".repeat(EVENT_LIMITS.nameLength + 1) },
    { ...payload, path: "https://example.test/" },
    { ...payload, path: "/home?secret=1" },
    { ...payload, path: "/home#hash" },
    { ...payload, path: "/" + "a".repeat(EVENT_LIMITS.pathLength) },
    { ...payload, occurredAt: "not-a-date" },
    { ...payload, occurredAt: "2026-02-30T12:00:00.000Z" },
    { ...payload, occurredAt: new Date().toISOString().replace("Z", "+00:00") },
    {
      ...payload,
      occurredAt: new Date(
        Date.now() - EVENT_LIMITS.maxAgeMs - 60_000,
      ).toISOString(),
    },
    {
      ...payload,
      occurredAt: new Date(
        Date.now() + EVENT_LIMITS.maxFutureMs + 60_000,
      ).toISOString(),
    },
    { ...payload, properties: null },
    { ...payload, properties: [] },
    { ...payload, properties: { nested: { value: true } } },
    { ...payload, properties: { list: [1] } },
    { ...payload, properties: { "": true } },
    {
      ...payload,
      properties: { ["a".repeat(EVENT_LIMITS.propertyNameLength + 1)]: true },
    },
    {
      ...payload,
      properties: { source: "a".repeat(EVENT_LIMITS.propertyStringLength + 1) },
    },
    {
      ...payload,
      properties: Object.fromEntries(
        Array.from({ length: EVENT_LIMITS.propertyCount + 1 }, (_, index) => [
          `p${index}`,
          true,
        ]),
      ),
    },
    { ...payload, properties: { email_address: "synthetic@example.test" } },
    { ...payload, properties: { password: "synthetic" } },
    { ...payload, properties: { card_number: "synthetic" } },
    { ...payload, properties: { value: "synthetic@example.test" } },
    { ...payload, properties: { value: "\u0000" } },
  ];
  for (const field of schema.required) {
    const missing = { ...payload };
    delete missing[field];
    invalidBodies.push(missing);
  }
  for (const value of invalidBodies) {
    const response = await submit(value);
    assert.equal(response.statusCode, 400, JSON.stringify(value));
  }
  const validProperties = {
    ...payload,
    eventId: randomUUID(),
    properties: {
      source: "navigation",
      count: 2,
      returning: true,
      optional: null,
    },
  };
  assert.equal((await submit(validProperties)).statusCode, 201);
  assert.deepEqual(
    (
      await prisma.event.findUniqueOrThrow({
        where: {
          projectId_eventId: {
            projectId: project.id,
            eventId: validProperties.eventId,
          },
        },
      })
    ).properties,
    validProperties.properties,
  );
  const jsonHeaders = {
    ...headers,
    "content-type": "application/json; charset=utf-8",
  };
  const json = JSON.stringify(payload);
  const padded =
    json + " ".repeat(EVENT_LIMITS.bodyBytes - Buffer.byteLength(json));
  assert.equal((await submit(padded, jsonHeaders)).statusCode, 200);
  assert.equal((await submit(padded + " ", jsonHeaders)).statusCode, 413);
  assert.equal((await submit("{", jsonHeaders)).statusCode, 400);
  assert.equal((await submit("null", jsonHeaders)).statusCode, 400);
  assert.equal(
    (await submit(json, { ...headers, "content-type": "text/plain" }))
      .statusCode,
    415,
  );
  assert.equal(
    (
      await submit(
        json.replace(/}$/, ',"properties":{"overflow":1e999}}'),
        jsonHeaders,
      )
    ).statusCode,
    400,
  );

  const rotatedKey = `pk_${randomBytes(32).toString("base64url")}`;
  await prisma.project.update({
    where: { id: project.id },
    data: { publicKey: rotatedKey },
  });
  assert.equal((await submit(payload)).statusCode, 401);
  assert.equal(
    (await submit(payload, { [EVENT_KEY_HEADER]: rotatedKey })).statusCode,
    200,
  );
  const concurrentEvent = { ...payload, eventId: randomUUID() };
  const rotatedHeaders = { [EVENT_KEY_HEADER]: rotatedKey, origin };
  const concurrent = await Promise.all(
    Array.from({ length: 4 }, () => submit(concurrentEvent, rotatedHeaders)),
  );
  assert.deepEqual(
    concurrent.map((response) => response.statusCode).sort(),
    [200, 200, 200, 201],
  );
  assert.equal(
    await prisma.event.count({
      where: { projectId: project.id },
    }),
    4,
  );

  const failedEvent = { ...payload, eventId: randomUUID() };
  const failedInsert = t.mock.method(
    app.get(EventRepository),
    "insert",
    async () => {
      throw new Error("Synthetic storage failure");
    },
  );
  try {
    const unavailable = await submit(failedEvent, rotatedHeaders);
    assert.equal(unavailable.statusCode, 503);
    assert.equal(unavailable.json().eventId, undefined);
  } finally {
    failedInsert.mock.restore();
  }
  assert.equal(
    await prisma.event.count({
      where: { projectId: project.id, eventId: failedEvent.eventId },
    }),
    0,
  );
  assert.equal((await submit(failedEvent, rotatedHeaders)).statusCode, 201);

  const otherHeaders = { [EVENT_KEY_HEADER]: otherKey, origin };
  assert.equal((await submit(payload, otherHeaders)).statusCode, 201);
  for (let index = 0; index < EVENT_LIMITS.requestsPerWindow - 2; index += 1) {
    assert.equal((await submit(payload, otherHeaders)).statusCode, 200);
  }
  const atLimit = await Promise.all([
    submit(payload, otherHeaders),
    submit(payload, otherHeaders),
  ]);
  assert.deepEqual(
    atLimit.map((response) => response.statusCode).sort(),
    [200, 429],
  );
  const limited = atLimit.find((response) => response.statusCode === 429);
  const retryAfter = Number(limited.headers["retry-after"]);
  assert.ok(retryAfter > 0 && retryAfter <= EVENT_LIMITS.rateWindowMs / 1000);
  assert.equal(limited.headers["access-control-allow-origin"], "*");
  assert.match(
    limited.headers["access-control-expose-headers"],
    /retry-after/i,
  );
  const otherRotatedKey = `pk_${randomBytes(32).toString("base64url")}`;
  await prisma.project.update({
    where: { id: otherProject.id },
    data: { publicKey: otherRotatedKey },
  });
  assert.equal(
    (await submit(payload, { [EVENT_KEY_HEADER]: otherRotatedKey })).statusCode,
    429,
  );
  assert.equal(
    await prisma.event.count({ where: { projectId: otherProject.id } }),
    1,
  );
  assert.equal((await submit(payload, rotatedHeaders)).statusCode, 200);

  const protectedMutation = await server.inject({
    method: "POST",
    url: "/auth/register",
    headers: { [EVENT_KEY_HEADER]: rotatedKey },
    payload: {
      email: "contract-test@example.test",
      password: "synthetic demo password 2026",
    },
  });
  assert.equal(protectedMutation.statusCode, 403);
  const protectedRead = await server.inject({
    method: "GET",
    url: "/projects",
    headers: { [EVENT_KEY_HEADER]: rotatedKey },
  });
  assert.equal(protectedRead.statusCode, 401);
});

test("Event rate limit resets after its window and isolates projects", (t) => {
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const limiter = new EventRateLimiter();
  for (let index = 0; index < EVENT_LIMITS.requestsPerWindow; index += 1) {
    assert.equal(limiter.consume("first"), undefined);
  }
  assert.equal(limiter.consume("first"), EVENT_LIMITS.rateWindowMs / 1000);
  assert.equal(limiter.consume("second"), undefined);
  now += EVENT_LIMITS.rateWindowMs - 1;
  assert.equal(limiter.consume("first"), 1);
  now += 1;
  assert.equal(limiter.consume("first"), undefined);
});
