import {
  Controller,
  Get,
  Header,
  Inject,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { SessionGuard } from "../auth/session.guard.ts";
import type { AuthenticatedRequest } from "../auth/session.guard.ts";
import { SESSION_COOKIE_NAME } from "../auth/sessions.service.ts";
import { OrganizationSummaryDto } from "./projects.dto.ts";
import { ProjectsService } from "./projects.service.ts";

@ApiTags("organizations")
@ApiCookieAuth(SESSION_COOKIE_NAME)
@ApiUnauthorizedResponse({ description: "Missing, expired or revoked session" })
@UseGuards(SessionGuard)
@Controller("organizations")
export class OrganizationsController {
  constructor(
    @Inject(ProjectsService) private readonly projects: ProjectsService,
  ) {}

  @Get()
  @Header("Cache-Control", "no-store")
  @ApiOkResponse({ type: OrganizationSummaryDto, isArray: true })
  list(@Req() request: AuthenticatedRequest) {
    return this.projects.listOrganizations(request.user.id);
  }
}
