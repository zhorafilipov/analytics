import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter } from "@nestjs/platform-fastify";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module.ts";
import { config } from "./config.ts";

const app = await NestFactory.create<NestFastifyApplication>(
  AppModule,
  new FastifyAdapter(),
);

const swaggerConfig = new DocumentBuilder()
  .setTitle("SaaS Analytics API")
  .setVersion("0.1.0")
  .build();

SwaggerModule.setup("docs", app, () =>
  SwaggerModule.createDocument(app, swaggerConfig),
);

app.enableShutdownHooks();
await app.listen(config.port);
