function readOrigin(value: string, name: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be an HTTP(S) origin`);
  }

  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error(`${name} must be an HTTP(S) origin`);
  }

  return url.origin;
}

export function readConfig(env: NodeJS.ProcessEnv = process.env) {
  const port = Number(env.API_PORT ?? "3002");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("API_PORT must be an integer between 1 and 65535");
  }

  let databaseUrl: URL;
  try {
    databaseUrl = new URL(env.DATABASE_URL ?? "");
  } catch {
    throw new Error("DATABASE_URL must be a PostgreSQL connection URL");
  }
  if (!["postgres:", "postgresql:"].includes(databaseUrl.protocol)) {
    throw new Error("DATABASE_URL must be a PostgreSQL connection URL");
  }

  const apiOrigin = readOrigin(
    env.API_ORIGIN ?? `http://localhost:${port}`,
    "API_ORIGIN",
  );
  const webOrigin = readOrigin(
    env.WEB_ORIGIN ?? "http://localhost:3000",
    "WEB_ORIGIN",
  );

  return { port, databaseUrl: databaseUrl.href, apiOrigin, webOrigin };
}

export const config = readConfig();
