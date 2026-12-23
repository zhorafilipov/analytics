import { Controller, NotImplementedException, Post } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiNotImplementedResponse,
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
import type { EventInput } from "@repo/shared";
import { PublicEventIngestion } from "../auth/csrf.guard.ts";
import {
  EVENT_LIMITS,
  PROJECT_KEY_SECURITY_SCHEME,
} from "./events.contract.ts";
import {
  DuplicateEventReceiptDto,
  EventInputDto,
  StoredEventReceiptDto,
} from "./events.dto.ts";

const pageView: EventInput = {
  eventId: "65a8891d-5803-4f4a-9b97-79cccaa1c49a",
  name: "page_view",
  visitorId: "b0949e83-ec24-4b6a-9f4e-5db8c99a1cb4",
  sessionId: "d429c319-ddec-4e53-80d4-85c812c1f535",
  path: "/pricing",
  occurredAt: "2026-01-01T12:00:00.000Z",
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
  @Post()
  @PublicEventIngestion()
  @ApiOperation({
    summary: "Submit an analytics event",
    description: `Contract for public-key-authenticated event ingestion. The JSON body limit is ${EVENT_LIMITS.bodyBytes / 1024} KiB. Success is acknowledged after persistence. Ingestion is currently unavailable (HTTP 501).`,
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
  })
  @ApiServiceUnavailableResponse({
    description: "Event storage is unavailable",
  })
  @ApiNotImplementedResponse({
    description: "Event ingestion is not implemented yet",
  })
  submit(): never {
    throw new NotImplementedException("Event ingestion is not implemented yet");
  }
}
