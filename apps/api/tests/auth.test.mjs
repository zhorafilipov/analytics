import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { test } from "node:test";
import { verify } from "argon2";
import {
  CSRF_HEADER_NAME,
  CSRF_HEADER_VALUE,
} from "../dist/auth/csrf.guard.js";
import { SESSION_COOKIE_NAME } from "../dist/auth/sessions.service.js";
import { config, readConfig } from "../dist/config.js";
import { createApp } from "../dist/create-app.js";
import { prisma } from "../dist/db.js";

const trustedHeaders = {
  origin: config.webOrigin,
  [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
};

function sessionCookie(response) {
  const header = response.headers["set-cookie"];
  const cookie = Array.isArray(header) ? header[0] : header;
  assert.equal(typeof cookie, "string");
  assert.match(cookie, /^analytics_session=/);
  assert.match(cookie, /; HttpOnly/i);
  assert.match(cookie, /; SameSite=Lax/i);
  assert.match(cookie, /; Path=\//i);
  assert.equal(
    /; Secure(?:;|$)/i.test(cookie),
    config.apiOrigin.startsWith("https:"),
  );
  return cookie.split(";")[0];
}

function hashCookie(cookie) {
  return createHash("sha256")
    .update(cookie.slice(`${SESSION_COOKIE_NAME}=`.length))
    .digest("hex");
}

test("Authentication origins must be explicit HTTP(S) origins", () => {
  const env = { DATABASE_URL: "postgresql://localhost/analytics" };
  assert.equal(readConfig(env).webOrigin, "http://localhost:3000");
  assert.throws(() => readConfig({ ...env, WEB_ORIGIN: "*" }), /WEB_ORIGIN/);
  assert.throws(
    () =>
      readConfig({ ...env, API_ORIGIN: "https://api.example.test/private" }),
    /API_ORIGIN/,
  );
});

test("Authentication validates input and protects session lifecycle", async (t) => {
  const app = await createApp();
  const email = `auth-test-${randomUUID()}@example.test`;
  const password = "synthetic demo password 2026";
  const credentials = { email, password };

  t.after(async () => {
    try {
      const fixture = await prisma.user.findUnique({
        where: { email },
        select: { id: true, memberships: { select: { organizationId: true } } },
      });
      if (fixture) {
        await prisma.$transaction([
          prisma.organization.deleteMany({
            where: {
              id: {
                in: fixture.memberships.map((item) => item.organizationId),
              },
            },
          }),
          prisma.user.delete({ where: { id: fixture.id } }),
        ]);
      }
    } finally {
      await app.close();
    }
  });

  await app.init();
  const server = app.getHttpAdapter().getInstance();
  await server.ready();

  const post = (url, payload, headers = trustedHeaders) =>
    server.inject({ method: "POST", url, payload, headers });
  const me = (cookie) =>
    server.inject({
      method: "GET",
      url: "/auth/me",
      headers: cookie ? { cookie } : {},
    });

  const health = await server.inject({ method: "GET", url: "/health" });
  assert.equal(health.statusCode, 200);
  assert.deepEqual(health.json(), { status: "ok", database: "up" });

  const preflight = await server.inject({
    method: "OPTIONS",
    url: "/auth/login",
    headers: {
      origin: config.webOrigin,
      "access-control-request-method": "POST",
      "access-control-request-headers": `content-type,${CSRF_HEADER_NAME}`,
    },
  });
  assert.equal(preflight.statusCode, 204);
  assert.equal(
    preflight.headers["access-control-allow-origin"],
    config.webOrigin,
  );
  assert.equal(preflight.headers["access-control-allow-credentials"], "true");

  const untrustedOrigin = "https://untrusted.example.test";
  const untrustedPreflight = await server.inject({
    method: "OPTIONS",
    url: "/auth/login",
    headers: {
      origin: untrustedOrigin,
      "access-control-request-method": "POST",
      "access-control-request-headers": CSRF_HEADER_NAME,
    },
  });
  assert.equal(
    untrustedPreflight.headers["access-control-allow-origin"],
    undefined,
  );

  assert.equal((await post("/auth/register", credentials, {})).statusCode, 403);
  assert.equal(
    (
      await post("/auth/register", credentials, {
        ...trustedHeaders,
        origin: untrustedOrigin,
      })
    ).statusCode,
    403,
  );
  assert.equal(
    (await post("/auth/register", { email: "invalid", password: "short" }))
      .statusCode,
    400,
  );
  assert.equal(
    (await post("/auth/register", { ...credentials, role: "OWNER" }))
      .statusCode,
    400,
  );
  assert.equal(
    (
      await post("/auth/register", {
        ...credentials,
        password: { value: password },
      })
    ).statusCode,
    400,
  );
  assert.equal(await prisma.user.count({ where: { email } }), 0);

  const registration = await post("/auth/register", credentials);
  assert.equal(registration.statusCode, 201);
  const account = registration.json();
  assert.equal(account.user.email, email);
  assert.equal(account.role, "OWNER");
  assert.equal("passwordHash" in account.user, false);

  const persisted = await prisma.user.findUniqueOrThrow({
    where: { id: account.user.id },
    include: { memberships: true },
  });
  assert.match(persisted.passwordHash, /^\$argon2id\$/);
  assert.equal(await verify(persisted.passwordHash, password), true);
  assert.equal(persisted.memberships.length, 1);
  assert.equal(persisted.memberships[0].role, "OWNER");

  assert.equal(
    (
      await post("/auth/register", {
        ...credentials,
        email: ` ${email.toUpperCase()} `,
      })
    ).statusCode,
    409,
  );
  assert.equal((await post("/auth/login", credentials, {})).statusCode, 403);
  const wrongPassword = await post("/auth/login", {
    ...credentials,
    password: "incorrect password",
  });
  const unknownAccount = await post("/auth/login", {
    ...credentials,
    email: `missing-${randomUUID()}@example.test`,
  });
  assert.equal(wrongPassword.statusCode, 401);
  assert.equal(unknownAccount.statusCode, 401);
  assert.deepEqual(wrongPassword.json(), unknownAccount.json());
  assert.equal((await me()).statusCode, 401);

  const login = await post("/auth/login", credentials);
  assert.equal(login.statusCode, 200);
  assert.deepEqual(login.json(), account.user);
  const firstCookie = sessionCookie(login);
  const firstHash = hashCookie(firstCookie);
  const storedSession = await prisma.session.findUniqueOrThrow({
    where: { tokenHash: firstHash },
  });
  assert.equal(storedSession.userId, account.user.id);
  assert.ok(storedSession.expiresAt.getTime() > Date.now());
  assert.deepEqual((await me(firstCookie)).json(), account.user);

  const nextLogin = await post("/auth/login", credentials, {
    ...trustedHeaders,
    cookie: firstCookie,
  });
  assert.equal(nextLogin.statusCode, 200);
  const nextCookie = sessionCookie(nextLogin);
  assert.notEqual(nextCookie, firstCookie);
  assert.equal((await me(firstCookie)).statusCode, 401);
  assert.equal(
    await prisma.session.findUnique({ where: { tokenHash: firstHash } }),
    null,
  );

  const expiredHash = hashCookie(nextCookie);
  await prisma.session.update({
    where: { tokenHash: expiredHash },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  assert.equal((await me(nextCookie)).statusCode, 401);
  assert.equal(
    (
      await post("/auth/logout", undefined, {
        ...trustedHeaders,
        cookie: nextCookie,
      })
    ).statusCode,
    204,
  );
  assert.equal(
    await prisma.session.findUnique({ where: { tokenHash: expiredHash } }),
    null,
  );

  const lastLogin = await post("/auth/login", credentials);
  assert.equal(lastLogin.statusCode, 200);
  const lastCookie = sessionCookie(lastLogin);
  assert.equal(
    (await post("/auth/logout", undefined, { cookie: lastCookie })).statusCode,
    403,
  );
  assert.equal((await me(lastCookie)).statusCode, 200);
  assert.equal(
    (
      await post("/auth/logout", undefined, {
        ...trustedHeaders,
        origin: untrustedOrigin,
        cookie: lastCookie,
      })
    ).statusCode,
    403,
  );

  const logout = await post("/auth/logout", undefined, {
    ...trustedHeaders,
    cookie: lastCookie,
  });
  assert.equal(logout.statusCode, 204);
  assert.match(sessionCookie(logout), /^analytics_session=$/);
  const clearHeader = logout.headers["set-cookie"];
  assert.match(
    Array.isArray(clearHeader) ? clearHeader[0] : clearHeader,
    /Max-Age=0|Expires=Thu, 01 Jan 1970/i,
  );
  assert.equal((await me(lastCookie)).statusCode, 401);
  assert.equal(
    await prisma.session.count({ where: { userId: account.user.id } }),
    0,
  );

  const swagger = await server.inject({ method: "GET", url: "/docs-json" });
  assert.equal(swagger.statusCode, 200);
  const document = swagger.json();
  assert.ok(document.paths["/auth/register"].post.requestBody);
  assert.ok(
    document.paths["/auth/login"].post.parameters.some(
      (parameter) => parameter.name === CSRF_HEADER_NAME,
    ),
  );
  assert.deepEqual(document.paths["/auth/me"].get.security, [
    { [SESSION_COOKIE_NAME]: [] },
  ]);
});
