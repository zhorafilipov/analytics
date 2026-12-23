import assert from "node:assert/strict";
import { test } from "node:test";

const expected = process.argv[2] ?? "healthy";
assert.ok(
  ["healthy", "degraded", "unavailable"].includes(expected),
  `Unknown expected status: ${expected}`,
);

const apiUrl = process.argv[3] ?? "http://localhost:3002";
const webUrl = process.argv[4] ?? "http://localhost:3000";

function request(url) {
  return fetch(url, { signal: AbortSignal.timeout(10000) });
}

test(`GET /health reports ${expected}`, async () => {
  if (expected === "unavailable") {
    await assert.rejects(() => request(`${apiUrl}/health`));
    return;
  }

  const response = await request(`${apiUrl}/health`);
  const healthy = expected === "healthy";
  assert.equal(response.status, healthy ? 200 : 503);
  assert.deepEqual(
    await response.json(),
    healthy
      ? { status: "ok", database: "up" }
      : { status: "error", database: "down" },
  );
});

test(`The web page reports ${expected}`, async () => {
  const response = await request(webUrl);
  assert.equal(response.status, 200);
  assert.ok((await response.text()).includes(`data-status="${expected}"`));
});

test(
  "Swagger documents the health endpoint",
  { skip: expected === "unavailable" },
  async () => {
    const response = await request(`${apiUrl}/docs-json`);
    assert.equal(response.status, 200);
    const document = await response.json();
    assert.ok(document.paths["/health"].get.responses["200"]);
    assert.ok(document.paths["/health"].get.responses["503"]);
  },
);
