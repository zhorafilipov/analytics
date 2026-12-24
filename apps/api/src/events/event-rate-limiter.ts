import { Injectable } from "@nestjs/common";
import { EVENT_LIMITS } from "./events.contract.ts";

interface RateWindow {
  count: number;
  expiresAt: number;
}

@Injectable()
export class EventRateLimiter {
  private readonly windows = new Map<string, RateWindow>();
  private nextCleanupAt = 0;

  /** Returns seconds until retry when the project's request budget is exhausted. */
  consume(projectId: string): number | undefined {
    const now = performance.now();
    if (now >= this.nextCleanupAt) {
      for (const [id, window] of this.windows) {
        if (window.expiresAt <= now) this.windows.delete(id);
      }
      this.nextCleanupAt = now + EVENT_LIMITS.rateWindowMs;
    }

    const window = this.windows.get(projectId);
    if (!window || window.expiresAt <= now) {
      this.windows.set(projectId, {
        count: 1,
        expiresAt: now + EVENT_LIMITS.rateWindowMs,
      });
      return;
    }
    if (window.count >= EVENT_LIMITS.requestsPerWindow) {
      return Math.ceil((window.expiresAt - now) / 1000);
    }
    window.count += 1;
  }
}
