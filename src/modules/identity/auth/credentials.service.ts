import { Injectable } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { compare } from 'bcryptjs';

const LEGACY_BCRYPT = /^\$2[aby]\$\d{2}\$/;

export interface PasswordCheck {
  valid: boolean;
  /** A replacement hash when the stored one is legacy bcrypt or uses outdated parameters. */
  rehash?: string;
}

@Injectable()
export class CredentialsService {
  constructor(private readonly hasher: PasswordHasher) {}

  hash(password: string): Promise<string> {
    return this.hasher.hash(password);
  }

  /** Timing-safe: with no stored hash it still does the work of a real check. */
  async verify(
    password: string,
    stored: string | null | undefined,
  ): Promise<PasswordCheck> {
    if (stored && LEGACY_BCRYPT.test(stored)) {
      const valid = await compare(password, stored);
      return valid
        ? { valid, rehash: await this.hasher.hash(password) }
        : { valid };
    }
    const valid = await this.hasher.verify(password, stored ?? undefined);
    if (valid && stored && this.hasher.needsRehash(stored)) {
      return { valid, rehash: await this.hasher.hash(password) };
    }
    return { valid };
  }
}
