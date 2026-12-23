import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import request from "supertest";

// The test server listens over HTTP on loopback. Keep the cookie settings
// consistent with that transport, independently of deployment configuration.
process.env.API_ORIGIN = "http://127.0.0.1";

const { createApp } = await import("../dist/create-app.js");
const { prisma } = await import("../dist/db.js");
const { config } = await import("../dist/config.js");
const { SESSION_COOKIE_NAME } =
  await import("../dist/auth/sessions.service.js");
const { CSRF_HEADER_NAME, CSRF_HEADER_VALUE } =
  await import("../dist/auth/csrf.guard.js");

const csrfHeaders = {
  Origin: config.webOrigin,
  [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
};
const fixtureEmails = new Set();
const password = "synthetic acceptance password 2026";
let app;
let server;

before(async () => {
  app = await createApp();
  await app.listen(0, "127.0.0.1");
  server = app.getHttpServer();
});

after(async () => {
  try {
    if (fixtureEmails.size === 0) return;

    const users = await prisma.user.findMany({
      where: { email: { in: [...fixtureEmails] } },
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
    await app?.close();
  }
});

function fixtureCredentials(label) {
  const email = `sprint02-${label}-${randomUUID()}@example.test`;
  fixtureEmails.add(email);
  return { email, password };
}

async function register(client, credentials) {
  const response = await client
    .post("/auth/register")
    .set(csrfHeaders)
    .send(credentials)
    .expect(201);
  assert.equal(response.body.user.email, credentials.email);
  assert.equal(response.body.role, "OWNER");
  assert.equal("passwordHash" in response.body.user, false);
  return response.body;
}

async function login(client, credentials) {
  const response = await client
    .post("/auth/login")
    .set(csrfHeaders)
    .send(credentials)
    .expect(200);
  const header = response.headers["set-cookie"]?.find((value) =>
    value.startsWith(`${SESSION_COOKIE_NAME}=`),
  );
  assert.ok(header, "Login must set a session cookie");
  assert.match(header, /; HttpOnly/i);
  assert.match(header, /; SameSite=Lax/i);
  assert.match(header, /; Path=\//i);
  assert.equal("token" in response.body, false);
  return { user: response.body, cookie: header.split(";")[0] };
}

function hashCookie(cookie) {
  return createHash("sha256")
    .update(cookie.slice(`${SESSION_COOKIE_NAME}=`.length))
    .digest("hex");
}

test("Repeated registration rejects the same normalized email and preserves the personal organization", async () => {
  const client = request.agent(server);
  const credentials = fixtureCredentials("duplicate");
  const orphanedOrganizations = { members: { none: {} } };
  const orphanCount = await prisma.organization.count({
    where: orphanedOrganizations,
  });

  const account = await register(client, credentials);
  const repeatedEmail = ` ${credentials.email.toUpperCase()} `;
  fixtureEmails.add(repeatedEmail);
  fixtureEmails.add(repeatedEmail.trim());
  await client
    .post("/auth/register")
    .set(csrfHeaders)
    .send({ ...credentials, email: repeatedEmail })
    .expect(409);

  const users = await prisma.user.findMany({
    where: { email: credentials.email },
    select: {
      id: true,
      memberships: { select: { organizationId: true, role: true } },
    },
  });
  assert.deepEqual(users, [
    {
      id: account.user.id,
      memberships: [{ organizationId: account.organization.id, role: "OWNER" }],
    },
  ]);
  assert.equal(
    await prisma.organization.count({ where: orphanedOrganizations }),
    orphanCount,
  );

  const { user } = await login(client, credentials);
  assert.deepEqual(user, account.user);
  await client.get("/auth/me").expect(200).expect(account.user);
});

test("Logout revokes the session on the server and rejects replay of its old cookie", async () => {
  const client = request.agent(server);
  const credentials = fixtureCredentials("session");
  const account = await register(client, credentials);
  const { cookie } = await login(client, credentials);
  const tokenHash = hashCookie(cookie);

  await client.get("/auth/me").expect(200).expect(account.user);
  await client.get("/projects").expect(200).expect([]);
  assert.ok(await prisma.session.findUnique({ where: { tokenHash } }));

  await client.post("/auth/logout").expect(403);
  await client.get("/auth/me").expect(200).expect(account.user);

  const logout = await client.post("/auth/logout").set(csrfHeaders).expect(204);
  const clearedCookie = logout.headers["set-cookie"]?.find((value) =>
    value.startsWith(`${SESSION_COOKIE_NAME}=`),
  );
  assert.ok(clearedCookie);
  assert.match(clearedCookie, /^analytics_session=;/);
  assert.match(clearedCookie, /Max-Age=0|Expires=Thu, 01 Jan 1970/i);
  assert.equal(await prisma.session.findUnique({ where: { tokenHash } }), null);

  await client.get("/auth/me").expect(401);
  await client.get("/projects").expect(401);
  await request(server).get("/auth/me").set("Cookie", cookie).expect(401);
  await request(server).get("/projects").set("Cookie", cookie).expect(401);
  await request(server)
    .post("/projects")
    .set(csrfHeaders)
    .set("Cookie", cookie)
    .send({
      organizationId: account.organization.id,
      name: "Revoked session project",
    })
    .expect(401);

  const nextLogin = await login(client, credentials);
  assert.notEqual(nextLogin.cookie, cookie);
  await client.get("/auth/me").expect(200).expect(account.user);
  await request(server).get("/auth/me").set("Cookie", cookie).expect(401);

  await prisma.session.update({
    where: { tokenHash: hashCookie(nextLogin.cookie) },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  await client.get("/auth/me").expect(401);
  await client.get("/projects").expect(401);
});

test("Two signed-in users can create and read only their own projects", async () => {
  const firstClient = request.agent(server);
  const secondClient = request.agent(server);
  const firstCredentials = fixtureCredentials("first");
  const secondCredentials = fixtureCredentials("second");
  const firstAccount = await register(firstClient, firstCredentials);
  const secondAccount = await register(secondClient, secondCredentials);
  const firstLogin = await login(firstClient, firstCredentials);
  await login(secondClient, secondCredentials);

  const firstCreation = await firstClient
    .post("/projects")
    .set(csrfHeaders)
    .send({
      organizationId: firstAccount.organization.id,
      name: "First website",
    })
    .expect(201);
  const secondCreation = await secondClient
    .post("/projects")
    .set(csrfHeaders)
    .send({
      organizationId: secondAccount.organization.id,
      name: "Second website",
    })
    .expect(201);
  const firstProject = firstCreation.body;
  const secondProject = secondCreation.body;
  assert.notEqual(firstProject.id, secondProject.id);
  assert.equal(firstProject.organizationId, firstAccount.organization.id);
  assert.equal(secondProject.organizationId, secondAccount.organization.id);

  const firstList = await firstClient.get("/projects").expect(200);
  const secondList = await secondClient.get("/projects").expect(200);
  assert.deepEqual(
    firstList.body.map((project) => project.id),
    [firstProject.id],
  );
  assert.deepEqual(
    secondList.body.map((project) => project.id),
    [secondProject.id],
  );

  const firstPath = `/projects/${firstProject.id}`;
  const secondPath = `/projects/${secondProject.id}`;
  await firstClient.get(firstPath).expect(200).expect(firstProject);
  await secondClient.get(secondPath).expect(200).expect(secondProject);

  const foreign = await firstClient.get(secondPath).expect(404);
  const missing = await firstClient
    .get(`/projects/${randomUUID()}`)
    .expect(404);
  assert.deepEqual(foreign.body, missing.body);
  await secondClient.get(firstPath).expect(404);
  await firstClient
    .post(`${secondPath}/rotate-key`)
    .set(csrfHeaders)
    .expect(404);
  await secondClient
    .post(`${firstPath}/rotate-key`)
    .set(csrfHeaders)
    .expect(404);
  await firstClient
    .post("/projects")
    .set(csrfHeaders)
    .send({
      organizationId: secondAccount.organization.id,
      name: "Foreign project",
    })
    .expect(404);
  await firstClient.get(firstPath).expect(200).expect(firstProject);
  await secondClient.get(secondPath).expect(200).expect(secondProject);
  await request(server)
    .get(firstPath)
    .set("Authorization", `Bearer ${firstProject.publicKey}`)
    .expect(401);

  await firstClient.post("/auth/logout").set(csrfHeaders).expect(204);
  await firstClient.get(firstPath).expect(401);
  await request(server)
    .get(firstPath)
    .set("Cookie", firstLogin.cookie)
    .expect(401);
  await secondClient.get("/projects").expect(200).expect(secondList.body);
  await secondClient.get(secondPath).expect(200).expect(secondProject);
});
