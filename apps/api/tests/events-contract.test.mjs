import assert from "node:assert/strict";
import { test } from "node:test";
import { createApp } from "../dist/create-app.js";
import {
  EVENT_KEY_HEADER,
  EVENT_LIMITS,
  PROJECT_KEY_SECURITY_SCHEME,
} from "../dist/events/events.contract.js";

test("POST /events exposes the public ingestion contract without acknowledging unsaved events", async (t) => {
  const app = await createApp();
  t.after(() => app.close());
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

  const headers = { [EVENT_KEY_HEADER]: `pk_${"a".repeat(43)}` };
  for (const example of Object.values(body.examples)) {
    const response = await server.inject({
      method: "POST",
      url: "/events",
      headers,
      payload: example.value,
    });
    assert.equal(response.statusCode, 501);
  }

  const protectedMutation = await server.inject({
    method: "POST",
    url: "/auth/register",
    headers,
    payload: {
      email: "contract-test@example.test",
      password: "synthetic demo password 2026",
    },
  });
  assert.equal(protectedMutation.statusCode, 403);
  const protectedRead = await server.inject({
    method: "GET",
    url: "/projects",
    headers,
  });
  assert.equal(protectedRead.statusCode, 401);
});
