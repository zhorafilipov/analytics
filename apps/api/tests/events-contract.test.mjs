import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import { createApp } from "../dist/create-app.js";
import { prisma } from "../dist/db.js";
import { EventProjectService } from "../dist/events/event-project.service.js";
import {
  EVENT_KEY_HEADER,
  EVENT_LIMITS,
  PROJECT_KEY_SECURITY_SCHEME,
} from "../dist/events/events.contract.js";

test("POST /events exposes the public ingestion contract without acknowledging unsaved events", async (t) => {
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
    "501",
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
  const headers = { [EVENT_KEY_HEADER]: publicKey };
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
  for (const example of Object.values(body.examples)) {
    const response = await submit({
      ...example.value,
      occurredAt: new Date().toISOString(),
    });
    assert.equal(response.statusCode, 501);
  }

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
    properties: {
      source: "navigation",
      count: 2,
      returning: true,
      optional: null,
    },
  };
  assert.equal((await submit(validProperties)).statusCode, 501);
  const jsonHeaders = {
    ...headers,
    "content-type": "application/json; charset=utf-8",
  };
  const json = JSON.stringify(payload);
  const padded =
    json + " ".repeat(EVENT_LIMITS.bodyBytes - Buffer.byteLength(json));
  assert.equal((await submit(padded, jsonHeaders)).statusCode, 501);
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
    501,
  );
  assert.equal(
    await prisma.event.count({
      where: { projectId: { in: [project.id, otherProject.id] } },
    }),
    0,
  );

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
