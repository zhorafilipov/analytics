import { Inject, Injectable } from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import { SESSION_COOKIE_NAME, SessionsService } from "./sessions.service.ts";
import type { SessionUser } from "./sessions.service.ts";

export type AuthenticatedRequest = FastifyRequest & { user: SessionUser };

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @Inject(SessionsService) private readonly sessions: SessionsService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    request.user = await this.sessions.requireUser(
      request.cookies[SESSION_COOKIE_NAME],
    );
    return true;
  }
}
