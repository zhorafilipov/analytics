import { Injectable } from "@nestjs/common";
import type { EventInput } from "@repo/shared";
import { prisma } from "../db.ts";
import { EventRepository } from "./event.repository.ts";

@Injectable()
export class PrismaEventRepository extends EventRepository {
  async insert(projectId: string, event: EventInput): Promise<boolean> {
    const result = await prisma.event.createMany({
      data: {
        projectId,
        eventId: event.eventId,
        name: event.name,
        visitorId: event.visitorId,
        sessionId: event.sessionId,
        path: event.path,
        occurredAt: new Date(event.occurredAt),
        properties: event.properties,
      },
      skipDuplicates: true,
    });
    return result.count === 1;
  }

  async findByTimeRange(
    projectId: string,
    from: Date,
    to: Date,
  ): Promise<EventInput[]> {
    const events = await prisma.event.findMany({
      where: { projectId, occurredAt: { gte: from, lt: to } },
      orderBy: [{ occurredAt: "asc" }, { eventId: "asc" }],
    });

    return events.map((event) => ({
      eventId: event.eventId,
      name: event.name,
      visitorId: event.visitorId,
      sessionId: event.sessionId,
      path: event.path,
      occurredAt: event.occurredAt.toISOString(),
      // Properties are written through the validated EventInput contract.
      ...(event.properties === null
        ? {}
        : {
            properties: event.properties as NonNullable<
              EventInput["properties"]
            >,
          }),
    }));
  }
}
