import argon2 from "argon2";
import type { IPasswordHasher } from "@core/application/ports/security.ports";

export interface Argon2Options {
  memoryCost?: number;
  timeCost?: number;
  parallelism?: number;
}

/**
 * Implementação OWASP de hashing de senhas usando Argon2id.
 * Desenvolvedor: Luis "BG"
 */
export class Argon2PasswordHasher implements IPasswordHasher {
  private readonly memoryCost: number;
  private readonly timeCost: number;
  private readonly parallelism: number;

  constructor(options: Argon2Options = {}) {
    this.memoryCost = options.memoryCost ?? 65536; // 64 MiB (OWASP)
    this.timeCost = options.timeCost ?? 3;
    this.parallelism = options.parallelism ?? 1;
  }

  public async hash(plainPassword: string): Promise<string> {
    return argon2.hash(plainPassword, {
      type: argon2.argon2id,
      memoryCost: this.memoryCost,
      timeCost: this.timeCost,
      parallelism: this.parallelism,
    });
  }

  public async verify(plainPassword: string, passwordHash: string): Promise<boolean> {
    if (!plainPassword || !passwordHash) {
      return false;
    }

    try {
      return await argon2.verify(passwordHash, plainPassword);
    } catch {
      return false;
    }
  }
}
