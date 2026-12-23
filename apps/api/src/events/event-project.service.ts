import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { prisma } from "../db.ts";

@Injectable()
export class EventProjectService {
  async resolveProjectId(publicKey: unknown): Promise<string> {
    if (
      typeof publicKey !== "string" ||
      !/^pk_[A-Za-z0-9_-]{43}$/u.test(publicKey)
    ) {
      throw new UnauthorizedException("Invalid project key");
    }
    const project = await prisma.project
      .findUnique({
        where: { publicKey },
        select: { id: true },
      })
      .catch(() => {
        throw new ServiceUnavailableException("Project lookup unavailable");
      });
    if (!project) throw new UnauthorizedException("Invalid project key");
    return project.id;
  }
}
