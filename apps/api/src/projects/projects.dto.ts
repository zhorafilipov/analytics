import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsString, IsUUID, Length } from "class-validator";
import { MemberRole } from "../generated/prisma/enums.ts";

export class CreateProjectDto {
  @ApiProperty({ format: "uuid" })
  @IsUUID()
  organizationId!: string;

  @ApiProperty({ example: "Demo website", minLength: 1, maxLength: 120 })
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @Length(1, 120)
  name!: string;
}

export class OrganizationSummaryDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ example: "Personal workspace" })
  name!: string;

  @ApiProperty({ enum: MemberRole })
  role!: MemberRole;
}

export class ProjectSummaryDto {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty({ format: "uuid" })
  organizationId!: string;

  @ApiProperty({ example: "Demo website" })
  name!: string;

  @ApiProperty({ type: String, format: "date-time" })
  createdAt!: string;

  @ApiProperty({ type: String, format: "date-time" })
  updatedAt!: string;
}

export class ProjectDetailsDto extends ProjectSummaryDto {
  @ApiProperty({
    description: "Public event ingestion key",
    pattern: "^pk_[A-Za-z0-9_-]{43}$",
  })
  publicKey!: string;
}
