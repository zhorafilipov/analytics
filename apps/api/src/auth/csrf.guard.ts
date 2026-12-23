import { ForbiddenException, Injectable } from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import { config } from "../config.ts";

export const CSRF_HEADER_NAME = "X-CSRF-Protection";
export const CSRF_HEADER_VALUE = "1";

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return true;

    const origin = request.headers.origin;
    if (
      request.headers[CSRF_HEADER_NAME.toLowerCase()] !== CSRF_HEADER_VALUE ||
      (origin !== undefined &&
        ![config.apiOrigin, config.webOrigin].includes(origin))
    ) {
      throw new ForbiddenException("CSRF validation failed");
    }

    return true;
  }
}
