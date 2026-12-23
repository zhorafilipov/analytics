import { Module } from "@nestjs/common";
import type { OnModuleDestroy } from "@nestjs/common";
import { AccountsModule } from "./accounts/accounts.module.ts";
import { AuthModule } from "./auth/auth.module.ts";
import { prisma } from "./db.ts";
import { HealthController } from "./health.controller.ts";
import { ProjectsModule } from "./projects/projects.module.ts";

@Module({
  imports: [AccountsModule, AuthModule, ProjectsModule],
  controllers: [HealthController],
})
export class AppModule implements OnModuleDestroy {
  async onModuleDestroy() {
    await prisma.$disconnect();
  }
}
