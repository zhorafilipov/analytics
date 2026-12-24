import { Module } from "@nestjs/common";
import { EventsController } from "./events.controller.ts";
import { EventRepository } from "./event.repository.ts";
import { PrismaEventRepository } from "./prisma-event.repository.ts";
import { EventProjectService } from "./event-project.service.ts";
import { EventRateLimiter } from "./event-rate-limiter.ts";

@Module({
  controllers: [EventsController],
  providers: [
    EventProjectService,
    EventRateLimiter,
    { provide: EventRepository, useClass: PrismaEventRepository },
  ],
  exports: [EventRepository],
})
export class EventsModule {}
