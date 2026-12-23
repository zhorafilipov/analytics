import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import type { FastifyReply, FastifyRequest } from "fastify";
import { config } from "../config.ts";
import { LoginDto, RegisterDto } from "./auth.dto.ts";
import { AuthService } from "./auth.service.ts";
import { CSRF_HEADER_NAME, CSRF_HEADER_VALUE } from "./csrf.guard.ts";
import { SessionGuard } from "./session.guard.ts";
import type { AuthenticatedRequest } from "./session.guard.ts";
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  SessionsService,
} from "./sessions.service.ts";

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

const cookieOptions = {
  httpOnly: true,
  secure: config.apiOrigin.startsWith("https:"),
  sameSite: "lax" as const,
  path: "/",
};

const userSchema = {
  type: "object",
  properties: {
    id: { type: "string", format: "uuid" },
    email: { type: "string", format: "email" },
  },
  required: ["id", "email"],
};

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(SessionsService) private readonly sessions: SessionsService,
  ) {}

  @Post("register")
  @Header("Cache-Control", "no-store")
  @ApiHeader(csrfHeader)
  @ApiCreatedResponse({
    description: "Account and personal organization created",
    schema: {
      type: "object",
      properties: {
        user: userSchema,
        organization: {
          type: "object",
          properties: {
            id: { type: "string", format: "uuid" },
            name: { type: "string" },
          },
          required: ["id", "name"],
        },
        role: { type: "string", enum: ["OWNER"] },
      },
      required: ["user", "organization", "role"],
    },
  })
  @ApiBadRequestResponse({ description: "Invalid registration data" })
  @ApiConflictResponse({ description: "Account already exists" })
  @ApiForbiddenResponse({ description: "CSRF validation failed" })
  register(@Body() input: RegisterDto) {
    return this.auth.register(input);
  }

  @Post("login")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @ApiHeader(csrfHeader)
  @ApiOkResponse({
    description: "Signed in; sets the HttpOnly session cookie",
    schema: userSchema,
  })
  @ApiBadRequestResponse({ description: "Invalid login data" })
  @ApiUnauthorizedResponse({ description: "Invalid email or password" })
  @ApiForbiddenResponse({ description: "CSRF validation failed" })
  async login(
    @Body() input: LoginDto,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const { user, session } = await this.auth.login(
      input,
      request.cookies[SESSION_COOKIE_NAME],
    );
    reply.setCookie(SESSION_COOKIE_NAME, session.token, {
      ...cookieOptions,
      expires: session.expiresAt,
      maxAge: SESSION_TTL_SECONDS,
    });
    return user;
  }

  @Get("me")
  @UseGuards(SessionGuard)
  @Header("Cache-Control", "no-store")
  @ApiCookieAuth(SESSION_COOKIE_NAME)
  @ApiOkResponse({
    description: "Current authenticated user",
    schema: userSchema,
  })
  @ApiUnauthorizedResponse({
    description: "Missing, expired or revoked session",
  })
  me(@Req() request: AuthenticatedRequest) {
    return request.user;
  }

  @Post("logout")
  @HttpCode(204)
  @Header("Cache-Control", "no-store")
  @ApiHeader(csrfHeader)
  @ApiNoContentResponse({ description: "Session revoked and cookie cleared" })
  @ApiForbiddenResponse({ description: "CSRF validation failed" })
  async logout(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    await this.sessions.revoke(request.cookies[SESSION_COOKIE_NAME]);
    reply.clearCookie(SESSION_COOKIE_NAME, cookieOptions);
  }
}
