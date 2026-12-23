import {
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata,
} from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { FastifyRequest } from "fastify";
import { config } from "../config.ts";

export const CSRF_HEADER_NAME = "X-CSRF-Protection";
export const CSRF_HEADER_VALUE = "1";
const PUBLIC_EVENT_INGESTION = Symbol("public-event-ingestion");
export const PublicEventIngestion = () =>
  SetMetadata(PUBLIC_EVENT_INGESTION, true);

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    if (
      ["GET", "HEAD", "OPTIONS"].includes(request.method) ||
      this.reflector.get<boolean>(
        PUBLIC_EVENT_INGESTION,
        context.getHandler(),
      ) === true
    )
      return true;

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
