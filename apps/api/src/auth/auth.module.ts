import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AccountsModule } from "../accounts/accounts.module.ts";
import { AuthController } from "./auth.controller.ts";
import { AuthService } from "./auth.service.ts";
import { CsrfGuard } from "./csrf.guard.ts";
import { SessionGuard } from "./session.guard.ts";
import { SessionsService } from "./sessions.service.ts";

@Module({
  imports: [AccountsModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionsService,
    SessionGuard,
    { provide: APP_GUARD, useClass: CsrfGuard },
  ],
  exports: [SessionGuard, SessionsService],
})
export class AuthModule {}
