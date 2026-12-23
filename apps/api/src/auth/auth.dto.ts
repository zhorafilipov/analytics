import { ApiProperty } from "@nestjs/swagger";
import type { AuthCredentials } from "@repo/shared";
import { Transform } from "class-transformer";
import { IsEmail, IsString, Length, MaxLength } from "class-validator";

const MAX_PASSWORD_LENGTH = 128;

class EmailDto {
  @ApiProperty({ example: "demo@example.test", maxLength: 254 })
  @Transform(({ value }) =>
    typeof value === "string" ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class RegisterDto extends EmailDto implements AuthCredentials {
  @ApiProperty({
    example: "a-long-demo-password",
    minLength: 15,
    maxLength: MAX_PASSWORD_LENGTH,
    writeOnly: true,
  })
  @IsString()
  @Length(15, MAX_PASSWORD_LENGTH)
  password!: string;
}

export class LoginDto extends EmailDto implements AuthCredentials {
  @ApiProperty({
    example: "a-long-demo-password",
    minLength: 1,
    maxLength: MAX_PASSWORD_LENGTH,
    writeOnly: true,
  })
  @IsString()
  @Length(1, MAX_PASSWORD_LENGTH)
  password!: string;
}
