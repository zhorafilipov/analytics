import "reflect-metadata";
import cookie from "@fastify/cookie";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter } from "@nestjs/platform-fastify";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module.ts";
import { CSRF_HEADER_NAME } from "./auth/csrf.guard.ts";
import { SESSION_COOKIE_NAME } from "./auth/sessions.service.ts";
import { config } from "./config.ts";
import {
  EVENT_KEY_HEADER,
  EVENT_LIMITS,
  PROJECT_KEY_SECURITY_SCHEME,
} from "./events/events.contract.ts";

export async function createApp() {
  const adapter = new FastifyAdapter();
  adapter.getInstance().addHook("onRoute", (route) => {
    if (route.method === "POST" && route.url === "/events") {
      route.bodyLimit = EVENT_LIMITS.bodyBytes;
    }
  });
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    adapter,
  );

  await app.register(cookie);
  app.enableCors((request, callback) => {
    const isIngestion =
      request.url.split("?", 1)[0] === "/events" &&
      ["POST", "OPTIONS"].includes(request.method);
    if (isIngestion) {
      callback(null, {
        origin: "*",
        credentials: false,
        methods: ["POST", "OPTIONS"],
        allowedHeaders: ["Content-Type", EVENT_KEY_HEADER],
        exposedHeaders: ["Retry-After"],
      });
      return;
    }
    callback(null, {
      origin: [config.apiOrigin, config.webOrigin],
      credentials: true,
      methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", CSRF_HEADER_NAME],
    });
  });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
      validationError: { target: false, value: false },
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle("SaaS Analytics API")
    .setVersion("0.1.0")
    .addCookieAuth(SESSION_COOKIE_NAME, { type: "apiKey" }, SESSION_COOKIE_NAME)
    .addApiKey(
      {
        type: "apiKey",
        in: "header",
        name: EVENT_KEY_HEADER,
        description: "Public project key for event ingestion only",
      },
      PROJECT_KEY_SECURITY_SCHEME,
    )
    .build();

  SwaggerModule.setup("docs", app, () =>
    SwaggerModule.createDocument(app, swaggerConfig),
  );

  return app;
}
