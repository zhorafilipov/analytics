import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import {
  CSRF_HEADER_NAME,
  CSRF_HEADER_VALUE,
} from "../dist/auth/csrf.guard.js";
import { SESSION_COOKIE_NAME } from "../dist/auth/sessions.service.js";
import { config } from "../dist/config.js";
import { createApp } from "../dist/create-app.js";
import { prisma } from "../dist/db.js";

const trustedHeaders = {
  origin: config.webOrigin,
  [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
};

test("Projects are isolated by organization and only owners can issue new keys", async (t) => {
  const app = await createApp();
  const emails = [
    `projects-a-${randomUUID()}@example.test`,
    `projects-b-${randomUUID()}@example.test`,
  ];

  t.after(async () => {
    try {
      const users = await prisma.user.findMany({
        where: { email: { in: emails } },
        select: {
          id: true,
          memberships: {
            where: { role: "OWNER" },
            select: { organizationId: true },
          },
        },
      });
      await prisma.$transaction([
        prisma.organization.deleteMany({
          where: {
            id: {
              in: users.flatMap((user) =>
                user.memberships.map((member) => member.organizationId),
              ),
            },
          },
        }),
        prisma.user.deleteMany({
          where: { id: { in: users.map((user) => user.id) } },
        }),
      ]);
    } finally {
      await app.close();
    }
  });

  await app.init();
  const server = app.getHttpAdapter().getInstance();
  await server.ready();

  const get = (url, cookie) =>
    server.inject({ method: "GET", url, headers: cookie ? { cookie } : {} });
  const post = (url, payload, cookie, headers = trustedHeaders) =>
    server.inject({
      method: "POST",
      url,
      payload,
      headers: { ...headers, ...(cookie ? { cookie } : {}) },
    });

  async function registerAndLogin(email) {
    const credentials = { email, password: "synthetic demo password 2026" };
    const registration = await post("/auth/register", credentials);
    assert.equal(registration.statusCode, 201);
    const account = registration.json();

    const login = await post("/auth/login", credentials);
    assert.equal(login.statusCode, 200);
    const header = login.headers["set-cookie"];
    const cookie = (Array.isArray(header) ? header[0] : header).split(";")[0];
    return { ...account, cookie };
  }

  assert.equal((await get("/organizations")).statusCode, 401);
  assert.equal((await get("/projects")).statusCode, 401);
  assert.equal(
    (
      await post("/projects", {
        organizationId: randomUUID(),
        name: "Unauthenticated",
      })
    ).statusCode,
    401,
  );

  const first = await registerAndLogin(emails[0]);
  const second = await registerAndLogin(emails[1]);

  const firstOrganizations = await get("/organizations", first.cookie);
  assert.equal(firstOrganizations.statusCode, 200);
  assert.deepEqual(firstOrganizations.json(), [
    { ...first.organization, role: "OWNER" },
  ]);
  assert.deepEqual((await get("/organizations", second.cookie)).json(), [
    { ...second.organization, role: "OWNER" },
  ]);

  const firstInput = {
    organizationId: first.organization.id,
    name: " First website ",
  };
  const secondInput = {
    organizationId: second.organization.id,
    name: "Second website",
  };

  assert.equal(
    (await post("/projects", firstInput, first.cookie, {})).statusCode,
    403,
  );
  assert.equal(
    (await post("/projects", { ...firstInput, name: " " }, first.cookie))
      .statusCode,
    400,
  );
  assert.equal(
    (
      await post(
        "/projects",
        { ...firstInput, organizationId: "invalid" },
        first.cookie,
      )
    ).statusCode,
    400,
  );
  assert.equal(
    (
      await post(
        "/projects",
        { ...firstInput, publicKey: "client-selected" },
        first.cookie,
      )
    ).statusCode,
    400,
  );
  assert.equal(
    (await post("/projects", secondInput, first.cookie)).statusCode,
    404,
  );
  assert.equal(
    (
      await post(
        "/projects",
        { ...firstInput, organizationId: randomUUID() },
        first.cookie,
      )
    ).statusCode,
    404,
  );
  assert.deepEqual((await get("/projects", first.cookie)).json(), []);
  assert.deepEqual((await get("/projects", second.cookie)).json(), []);

  const firstCreation = await post("/projects", firstInput, first.cookie);
  assert.equal(firstCreation.statusCode, 201);
  const firstProject = firstCreation.json();
  assert.equal(firstProject.name, "First website");
  assert.equal(firstProject.organizationId, first.organization.id);
  assert.match(firstProject.publicKey, /^pk_[A-Za-z0-9_-]{43}$/);

  const secondCreation = await post("/projects", secondInput, second.cookie);
  assert.equal(secondCreation.statusCode, 201);
  const secondProject = secondCreation.json();
  assert.equal(secondProject.organizationId, second.organization.id);
  assert.match(secondProject.publicKey, /^pk_[A-Za-z0-9_-]{43}$/);
  assert.notEqual(firstProject.publicKey, secondProject.publicKey);

  const firstProjects = await get("/projects", first.cookie);
  const secondProjects = await get("/projects", second.cookie);
  assert.equal(firstProjects.statusCode, 200);
  assert.equal(secondProjects.statusCode, 200);
  assert.deepEqual(
    firstProjects.json().map((project) => project.id),
    [firstProject.id],
  );
  assert.deepEqual(
    secondProjects.json().map((project) => project.id),
    [secondProject.id],
  );
  assert.equal("publicKey" in firstProjects.json()[0], false);

  const firstPath = `/projects/${firstProject.id}`;
  const secondPath = `/projects/${secondProject.id}`;
  const detail = await get(firstPath, first.cookie);
  assert.equal(detail.statusCode, 200);
  assert.deepEqual(detail.json(), firstProject);
  assert.equal((await get(secondPath, first.cookie)).statusCode, 404);
  assert.equal((await get(firstPath, second.cookie)).statusCode, 404);
  assert.equal((await get("/projects/invalid", first.cookie)).statusCode, 400);
  assert.equal(
    (await get(`/projects/${randomUUID()}`, first.cookie)).statusCode,
    404,
  );
  assert.equal(
    (
      await server.inject({
        method: "GET",
        url: firstPath,
        headers: { authorization: `Bearer ${firstProject.publicKey}` },
      })
    ).statusCode,
    401,
  );

  const rotateFirstPath = `${firstPath}/rotate-key`;
  assert.equal(
    (await post(rotateFirstPath, undefined, second.cookie)).statusCode,
    404,
  );
  assert.equal(
    (await post(rotateFirstPath, undefined, first.cookie, {})).statusCode,
    403,
  );
  assert.equal(
    (await post(`${secondPath}/rotate-key`, undefined, first.cookie))
      .statusCode,
    404,
  );
  assert.equal(
    (await get(firstPath, first.cookie)).json().publicKey,
    firstProject.publicKey,
  );
  assert.equal(
    (await get(secondPath, second.cookie)).json().publicKey,
    secondProject.publicKey,
  );

  const rotation = await post(rotateFirstPath, undefined, first.cookie);
  assert.equal(rotation.statusCode, 200);
  const rotatedProject = rotation.json();
  assert.equal(rotatedProject.id, firstProject.id);
  assert.equal(rotatedProject.organizationId, firstProject.organizationId);
  assert.notEqual(rotatedProject.publicKey, firstProject.publicKey);
  assert.match(rotatedProject.publicKey, /^pk_[A-Za-z0-9_-]{43}$/);
  assert.equal(
    await prisma.project.findUnique({
      where: { publicKey: firstProject.publicKey },
    }),
    null,
  );
  assert.equal(
    (await get(firstPath, first.cookie)).json().publicKey,
    rotatedProject.publicKey,
  );

  await prisma.member.create({
    data: {
      organizationId: first.organization.id,
      userId: second.user.id,
      role: "VIEWER",
    },
  });
  assert.equal((await get(firstPath, second.cookie)).statusCode, 200);
  assert.ok(
    (await get("/organizations", second.cookie))
      .json()
      .some(
        (organization) =>
          organization.id === first.organization.id &&
          organization.role === "VIEWER",
      ),
  );
  assert.equal(
    (await post("/projects", firstInput, second.cookie)).statusCode,
    404,
  );
  assert.equal(
    (await post(rotateFirstPath, undefined, second.cookie)).statusCode,
    404,
  );
  await prisma.member.delete({
    where: {
      organizationId_userId: {
        organizationId: first.organization.id,
        userId: second.user.id,
      },
    },
  });
  assert.equal((await get(firstPath, second.cookie)).statusCode, 404);
  assert.equal(
    (await get(firstPath, first.cookie)).json().publicKey,
    rotatedProject.publicKey,
  );

  assert.equal(
    (await post("/auth/logout", undefined, second.cookie)).statusCode,
    204,
  );
  assert.equal((await get("/projects", second.cookie)).statusCode, 401);

  const swagger = await get("/docs-json");
  assert.equal(swagger.statusCode, 200);
  const paths = swagger.json().paths;
  assert.ok(paths["/organizations"].get);
  assert.ok(paths["/projects"].post.requestBody);
  assert.deepEqual(paths["/projects/{id}"].get.security, [
    { [SESSION_COOKIE_NAME]: [] },
  ]);
  assert.ok(
    paths["/projects/{id}/rotate-key"].post.parameters.some(
      (parameter) => parameter.name === CSRF_HEADER_NAME,
    ),
  );
});
