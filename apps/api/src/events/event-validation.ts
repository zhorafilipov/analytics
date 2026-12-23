import { BadRequestException } from "@nestjs/common";
import { isISO8601, isUUID } from "class-validator";
import type { EventInput } from "@repo/shared";
import { EVENT_LIMITS } from "./events.contract.ts";

const eventFields = new Set([
  "eventId",
  "name",
  "visitorId",
  "sessionId",
  "path",
  "occurredAt",
  "properties",
]);
const sensitivePropertyNames = new Set([
  "password",
  "passwd",
  "passwordhash",
  "email",
  "emailaddress",
  "creditcard",
  "cardnumber",
  "cvv",
  "cvc",
  "paymentdetails",
  "accesstoken",
  "refreshtoken",
]);
const emailPattern = /[^\s@/]+@[^\s@/]+\.[^\s@/]+/u;
const utcTimestamp =
  /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?Z$/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validText(value: unknown, maxLength: number): value is string {
  return (
    typeof value === "string" &&
    [...value].length <= maxLength &&
    !value.includes("\0") &&
    !/[\uD800-\uDFFF]/u.test(value) &&
    !emailPattern.test(value)
  );
}

function validateProperties(properties: unknown) {
  if (
    !isRecord(properties) ||
    Object.keys(properties).length > EVENT_LIMITS.propertyCount
  ) {
    throw new BadRequestException("Invalid event properties");
  }
  for (const [key, value] of Object.entries(properties)) {
    if (
      !validText(key, EVENT_LIMITS.propertyNameLength) ||
      !key.trim() ||
      sensitivePropertyNames.has(key.toLowerCase().replace(/[^a-z]/g, ""))
    ) {
      throw new BadRequestException("Invalid event property name");
    }
    if (
      value !== null &&
      typeof value !== "boolean" &&
      !(typeof value === "number" && Number.isFinite(value)) &&
      !validText(value, EVENT_LIMITS.propertyStringLength)
    ) {
      throw new BadRequestException("Invalid event property value");
    }
  }
}

export function assertValidEvent(body: unknown): asserts body is EventInput {
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !eventFields.has(key))
  ) {
    throw new BadRequestException("Invalid event body");
  }
  for (const field of ["eventId", "visitorId", "sessionId"] as const) {
    if (!isUUID(body[field])) throw new BadRequestException(`Invalid ${field}`);
  }
  if (!validText(body.name, EVENT_LIMITS.nameLength) || !body.name.trim()) {
    throw new BadRequestException("Invalid event name");
  }
  if (
    !validText(body.path, EVENT_LIMITS.pathLength) ||
    !/^\/[^?#]*$/u.test(body.path)
  ) {
    throw new BadRequestException("Invalid event path");
  }
  if (
    typeof body.occurredAt !== "string" ||
    !utcTimestamp.test(body.occurredAt) ||
    !isISO8601(body.occurredAt, { strict: true, strictSeparator: true })
  ) {
    throw new BadRequestException("Invalid event timestamp");
  }
  const timestamp = Date.parse(body.occurredAt);
  const now = Date.now();
  if (
    !Number.isFinite(timestamp) ||
    timestamp < now - EVENT_LIMITS.maxAgeMs ||
    timestamp > now + EVENT_LIMITS.maxFutureMs
  ) {
    throw new BadRequestException(
      "Event timestamp outside the accepted time window",
    );
  }
  if (Object.hasOwn(body, "properties")) validateProperties(body.properties);
}
