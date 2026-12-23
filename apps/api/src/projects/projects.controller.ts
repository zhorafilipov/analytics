import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE } from "../auth/csrf.guard.ts";
import { SessionGuard } from "../auth/session.guard.ts";
import type { AuthenticatedRequest } from "../auth/session.guard.ts";
import { SESSION_COOKIE_NAME } from "../auth/sessions.service.ts";
import {
  CreateProjectDto,
  ProjectDetailsDto,
  ProjectSummaryDto,
} from "./projects.dto.ts";
import { ProjectsService } from "./projects.service.ts";

const csrfHeader = {
  name: CSRF_HEADER_NAME,
  required: true,
  description: "Required for state-changing requests",
  schema: {
    type: "string",
    enum: [CSRF_HEADER_VALUE],
    default: CSRF_HEADER_VALUE,
  },
};

@ApiTags("projects")
@ApiCookieAuth(SESSION_COOKIE_NAME)
@ApiUnauthorizedResponse({ description: "Missing, expired or revoked session" })
@UseGuards(SessionGuard)
@Controller("projects")
export class ProjectsController {
  constructor(
    @Inject(ProjectsService) private readonly projects: ProjectsService,
  ) {}

  @Get()
  @Header("Cache-Control", "no-store")
  @ApiOkResponse({ type: ProjectSummaryDto, isArray: true })
  list(@Req() request: AuthenticatedRequest) {
    return this.projects.list(request.user.id);
  }

  @Post()
  @Header("Cache-Control", "no-store")
  @ApiHeader(csrfHeader)
  @ApiCreatedResponse({ type: ProjectDetailsDto })
  @ApiBadRequestResponse({ description: "Invalid project data" })
  @ApiNotFoundResponse({
    description: "Organization not found or owner access required",
  })
  @ApiForbiddenResponse({ description: "CSRF validation failed" })
  create(
    @Req() request: AuthenticatedRequest,
    @Body() input: CreateProjectDto,
  ) {
    return this.projects.create(request.user.id, input);
  }

  @Get(":id")
  @Header("Cache-Control", "no-store")
  @ApiParam({ name: "id", schema: { type: "string", format: "uuid" } })
  @ApiOkResponse({ type: ProjectDetailsDto })
  @ApiBadRequestResponse({ description: "Invalid project ID" })
  @ApiNotFoundResponse({ description: "Project not found" })
  getById(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.projects.getById(request.user.id, id);
  }

  @Post(":id/rotate-key")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @ApiHeader(csrfHeader)
  @ApiParam({ name: "id", schema: { type: "string", format: "uuid" } })
  @ApiOkResponse({ type: ProjectDetailsDto })
  @ApiBadRequestResponse({ description: "Invalid project ID" })
  @ApiNotFoundResponse({
    description: "Project not found or owner access required",
  })
  @ApiForbiddenResponse({ description: "CSRF validation failed" })
  rotatePublicKey(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.projects.rotatePublicKey(request.user.id, id);
  }
}
