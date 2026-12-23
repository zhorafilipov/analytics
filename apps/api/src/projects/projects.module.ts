import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.ts";
import { OrganizationsController } from "./organizations.controller.ts";
import { ProjectsController } from "./projects.controller.ts";
import { ProjectsService } from "./projects.service.ts";

@Module({
  imports: [AuthModule],
  controllers: [OrganizationsController, ProjectsController],
  providers: [ProjectsService],
})
export class ProjectsModule {}
