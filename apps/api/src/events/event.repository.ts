import type { EventInput } from "@repo/shared";

export abstract class EventRepository {
  /** Returns true after insertion, false if the event already exists. */
  abstract insert(projectId: string, event: EventInput): Promise<boolean>;

  /** Reads events in the half-open interval [from, to) for an authorized project. */
  abstract findByTimeRange(
    projectId: string,
    from: Date,
    to: Date,
  ): Promise<EventInput[]>;
}
