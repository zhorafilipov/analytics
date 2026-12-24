import {
  Body,
  Controller,
  Headers,
  HttpException,
  HttpStatus,
  Inject,
  Post,
  Res,
  ServiceUnavailableException,
  UnsupportedMediaTypeException,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiSecurity,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
  ApiUnsupportedMediaTypeResponse,
  getSchemaPath,
} from "@nestjs/swagger";
import type { EventInput, EventReceipt } from "@repo/shared";
import type { FastifyReply } from "fastify";
import { PublicEventIngestion } from "../auth/csrf.guard.ts";
import {
  EVENT_KEY_HEADER,
  EVENT_LIMITS,
  PROJECT_KEY_SECURITY_SCHEME,
} from "./events.contract.ts";
import {
  DuplicateEventReceiptDto,
  EventInputDto,
  StoredEventReceiptDto,
} from "./events.dto.ts";
import { EventProjectService } from "./event-project.service.ts";
import { assertValidEvent } from "./event-validation.ts";
import { EventRepository } from "./event.repository.ts";
import { EventRateLimiter } from "./event-rate-limiter.ts";

const pageView: EventInput = {
  eventId: "65a8891d-5803-4f4a-9b97-79cccaa1c49a",
  name: "page_view",
  visitorId: "b0949e83-ec24-4b6a-9f4e-5db8c99a1cb4",
  sessionId: "d429c319-ddec-4e53-80d4-85c812c1f535",
  path: "/pricing",
  occurredAt: new Date().toISOString(),
};

const signup: EventInput = {
  ...pageView,
  eventId: "ac09d36c-bb64-44cf-980a-4fdd65c475dd",
  name: "signup",
  path: "/signup",
  properties: { source: "pricing", completed: true },
};

@ApiTags("events")
@ApiExtraModels(EventInputDto)
@Controller("events")
export class EventsController {
  constructor(
    @Inject(EventProjectService) private readonly projects: EventProjectService,
    @Inject(EventRepository) private readonly repository: EventRepository,
    @Inject(EventRateLimiter) private readonly rateLimiter: EventRateLimiter,
  ) {}

  @Post()
  @PublicEventIngestion()
  @ApiOperation({
    summary: "Submit an analytics event",
    description: `Public-key-authenticated event ingestion. The JSON body limit is ${EVENT_LIMITS.bodyBytes / 1024} KiB. Rate limit: ${EVENT_LIMITS.requestsPerWindow} requests per project per ${EVENT_LIMITS.rateWindowMs / 1000} seconds. Receipts are returned after persistence.`,
  })
  @ApiSecurity(PROJECT_KEY_SECURITY_SCHEME)
  @ApiConsumes("application/json")
  @ApiBody({
    required: true,
    schema: { $ref: getSchemaPath(EventInputDto) },
    examples: {
      page_view: { summary: "Page view", value: pageView },
      signup: { summary: "Signup event", value: signup },
    },
  })
  @ApiCreatedResponse({
    type: StoredEventReceiptDto,
    description: "New event persisted",
  })
  @ApiOkResponse({
    type: DuplicateEventReceiptDto,
    description: "Event ID already stored for the project",
  })
  @ApiBadRequestResponse({ description: "Invalid event data" })
  @ApiUnauthorizedResponse({ description: "Missing or invalid project key" })
  @ApiPayloadTooLargeResponse({
    description: "Event payload exceeds the size limit",
  })
  @ApiUnsupportedMediaTypeResponse({ description: "JSON body required" })
  @ApiTooManyRequestsResponse({
    description: "Event ingestion rate limit exceeded",
    headers: {
      "Retry-After": {
        description: "Seconds until the request window resets",
        schema: { type: "integer" },
      },
    },
  })
  @ApiServiceUnavailableResponse({
    description: "Event storage is unavailable",
  })
  async submit(
    @Headers(EVENT_KEY_HEADER.toLowerCase()) publicKey: unknown,
    @Headers("content-type") contentType: unknown,
    @Body() body: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<EventReceipt> {
    if (
      typeof contentType !== "string" ||
      contentType.split(";", 1)[0]?.trim().toLowerCase() !== "application/json"
    ) {
      throw new UnsupportedMediaTypeException("JSON body required");
    }
    const projectId = await this.projects.resolveProjectId(publicKey);
    const retryAfter = this.rateLimiter.consume(projectId);
    if (retryAfter !== undefined) {
      reply.header("Retry-After", String(retryAfter));
      throw new HttpException(
        "Event ingestion rate limit exceeded",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    assertValidEvent(body);
    const inserted = await this.repository.insert(projectId, body).catch(() => {
      throw new ServiceUnavailableException("Event storage unavailable");
    });
    reply.code(inserted ? HttpStatus.CREATED : HttpStatus.OK);
    return { eventId: body.eventId, status: inserted ? "stored" : "duplicate" };
  }
}
