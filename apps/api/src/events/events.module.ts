import { Module } from "@nestjs/common";
import { EventsController } from "./events.controller.ts";
import { EventRepository } from "./event.repository.ts";
import { PrismaEventRepository } from "./prisma-event.repository.ts";
import { EventProjectService } from "./event-project.service.ts";

@Module({
  controllers: [EventsController],
  providers: [
    EventProjectService,
    { provide: EventRepository, useClass: PrismaEventRepository },
  ],
  exports: [EventRepository],
})
export class EventsModule {}
