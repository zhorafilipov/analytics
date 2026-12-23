import {
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { argon2id, hash, verify } from "argon2";
import type { HashOptions } from "argon2";
import { AccountsService } from "../accounts/accounts.service.ts";
import { prisma } from "../db.ts";
import { Prisma } from "../generated/prisma/client.ts";
import type { LoginDto, RegisterDto } from "./auth.dto.ts";
import { SessionsService } from "./sessions.service.ts";

const PASSWORD_HASH_OPTIONS: HashOptions = {
  type: argon2id,
  memoryCost: 19 * 1024,
  timeCost: 2,
  parallelism: 1,
};

@Injectable()
export class AuthService {
  constructor(
    @Inject(AccountsService) private readonly accounts: AccountsService,
    @Inject(SessionsService) private readonly sessions: SessionsService,
  ) {}

  async register(input: RegisterDto) {
    const passwordHash = await hash(input.password, PASSWORD_HASH_OPTIONS);

    try {
      return await this.accounts.createAccount({
        email: input.email,
        passwordHash,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException("Account already exists");
      }
      throw error;
    }
  }

  async login(input: LoginDto, previousToken?: string) {
    const user = await prisma.user.findUnique({
      where: { email: input.email.trim().toLowerCase() },
      select: { id: true, email: true, passwordHash: true },
    });

    if (!user) {
      // Perform comparable password work for an unknown account.
      await hash(input.password, PASSWORD_HASH_OPTIONS);
      throw new UnauthorizedException("Invalid email or password");
    }

    let matches = false;
    try {
      matches = await verify(user.passwordHash, input.password);
    } catch {
      // A malformed stored hash must not authenticate an account.
    }
    if (!matches) throw new UnauthorizedException("Invalid email or password");

    const session = await this.sessions.create(user.id, previousToken);
    return { user: { id: user.id, email: user.email }, session };
  }
}
