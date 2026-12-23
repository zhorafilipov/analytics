import { Module } from "@nestjs/common";
import type { OnModuleDestroy } from "@nestjs/common";
import { AccountsModule } from "./accounts/accounts.module.ts";
import { prisma } from "./db.ts";
import { HealthController } from "./health.controller.ts";

@Module({ imports: [AccountsModule], controllers: [HealthController] })
export class AppModule implements OnModuleDestroy {
  async onModuleDestroy() {
    await prisma.$disconnect();
  }
}
