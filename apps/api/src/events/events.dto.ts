import { ApiProperty, ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";
import type {
  EventInput,
  EventPropertyValue,
  EventReceipt,
} from "@repo/shared";
import { EVENT_LIMITS } from "./events.contract.ts";

@ApiSchema({ additionalProperties: false })
export class EventInputDto implements EventInput {
  @ApiProperty({
    format: "uuid",
    example: "65a8891d-5803-4f4a-9b97-79cccaa1c49a",
    description:
      "Unique event identifier reused on retries within this project",
  })
  eventId!: string;

  @ApiProperty({
    example: "page_view",
    minLength: 1,
    maxLength: EVENT_LIMITS.nameLength,
    pattern: "\\S",
    description: "Non-blank event name",
  })
  name!: string;

  @ApiProperty({
    format: "uuid",
    example: "b0949e83-ec24-4b6a-9f4e-5db8c99a1cb4",
    description: "Random visitor identifier scoped to the project",
  })
  visitorId!: string;

  @ApiProperty({
    format: "uuid",
    example: "d429c319-ddec-4e53-80d4-85c812c1f535",
    description: "Random browser session identifier scoped to the project",
  })
  sessionId!: string;

  @ApiProperty({
    example: "/pricing",
    minLength: 1,
    maxLength: EVENT_LIMITS.pathLength,
    pattern: "^/[^?#]*$",
    description: "Page path without query string or fragment",
  })
  path!: string;

  @ApiProperty({
    type: String,
    format: "date-time",
    pattern: "Z$",
    example: new Date().toISOString(),
    description:
      "ISO 8601 UTC timestamp with seconds and optional milliseconds, at most 7 days old and 5 minutes ahead of server time",
  })
  occurredAt!: string;

  @ApiPropertyOptional({
    type: "object",
    maxProperties: EVENT_LIMITS.propertyCount,
    additionalProperties: {
      oneOf: [
        {
          type: "string",
          maxLength: EVENT_LIMITS.propertyStringLength,
          nullable: true,
        },
        { type: "number" },
        { type: "boolean" },
      ],
    },
    example: { source: "navigation", returning: false },
    description: `Flat object with non-blank property names from 1 to ${EVENT_LIMITS.propertyNameLength} characters. Values may be strings, finite numbers, booleans or null. Sensitive property names and email addresses are rejected. Exclude passwords, payment details and other sensitive data.`,
  })
  properties?: Record<string, EventPropertyValue>;
}

class EventReceiptDto {
  @ApiProperty({
    format: "uuid",
    example: "65a8891d-5803-4f4a-9b97-79cccaa1c49a",
  })
  eventId!: string;
}

export class StoredEventReceiptDto
  extends EventReceiptDto
  implements EventReceipt
{
  @ApiProperty({ enum: ["stored"] })
  status!: "stored";
}

export class DuplicateEventReceiptDto
  extends EventReceiptDto
  implements EventReceipt
{
  @ApiProperty({ enum: ["duplicate"] })
  status!: "duplicate";
}
