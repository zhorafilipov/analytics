import { Module } from "@nestjs/common";
import type { OnModuleDestroy } from "@nestjs/common";
import { prisma } from "./db.ts";
import { HealthController } from "./health.controller.ts";

@Module({ controllers: [HealthController] })
export class AppModule implements OnModuleDestroy {
  async onModuleDestroy() {
    await prisma.$disconnect();
  }
}
