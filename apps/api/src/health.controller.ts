import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import {
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
} from "@nestjs/swagger";
import { prisma } from "./db.ts";

@ApiTags("health")
@Controller("health")
export class HealthController {
  @Get()
  @ApiOkResponse({
    description: "PostgreSQL is reachable",
    schema: { example: { status: "ok", database: "up" } },
  })
  @ApiServiceUnavailableResponse({
    description: "PostgreSQL is unavailable",
    schema: { example: { status: "error", database: "down" } },
  })
  async check() {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return { status: "ok", database: "up" };
    } catch {
      throw new ServiceUnavailableException({
        status: "error",
        database: "down",
      });
    }
  }
}
