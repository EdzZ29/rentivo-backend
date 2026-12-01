import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, type Repository } from 'typeorm';
import { AppException } from '../../common/errors/app.exception.js';
import { AppConfig } from '../../config/app-config.js';
import { durationToMs } from './crypto/access-token.js';
import { RefreshToken } from './entities/refresh-token.entity.js';

/**
 * A spent token presented again within this window is answered 401 without revoking the family:
 * it is almost always the same browser sending two requests at once (parallel page loads), not a
 * stolen token. Later reuse revokes every token of the session.
 */
const REUSE_GRACE_MS = 30_000;

export const invalidRefreshToken = () =>
  new AppException(
    401,
    'INVALID_REFRESH_TOKEN',
    'The session has expired. Please log in again.',
  );

export interface IssuedRefreshToken {
  token: string;
  familyId: string;
  expiresAt: Date;
}

/**
 * Opaque, single-use refresh tokens (api-conventions.md §4). Only an HMAC of each token is
 * stored; rotation is atomic (a conditional UPDATE), and reuse of a spent token revokes the family.
 */
@Injectable()
export class RefreshTokensService {
  private readonly logger = new Logger(RefreshTokensService.name);
  private readonly ttlMs: number;

  constructor(
    @InjectRepository(RefreshToken)
    private readonly tokens: Repository<RefreshToken>,
    private readonly config: AppConfig,
  ) {
    this.ttlMs = durationToMs(config.jwt.refreshExpiresIn);
  }

  get ttlSeconds(): number {
    return Math.floor(this.ttlMs / 1000);
  }

  async issue(
    userId: string,
    userAgent: string | null,
    familyId: string = randomUUID(),
  ): Promise<IssuedRefreshToken> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + this.ttlMs);
    await this.tokens.insert({
      userId,
      familyId,
      tokenHash: this.hash(token),
      expiresAt,
      usedAt: null,
      revokedAt: null,
      userAgent: userAgent?.slice(0, 255) ?? null,
    });
    return { token, familyId, expiresAt };
  }

  /** Spends `token` and returns its owner and session. Throws 401 INVALID_REFRESH_TOKEN otherwise. */
  async consume(token: string): Promise<{ userId: string; familyId: string }> {
    const found = await this.tokens.findOne({
      where: { tokenHash: this.hash(token) },
    });
    if (!found || found.revokedAt || found.expiresAt.getTime() <= Date.now())
      throw invalidRefreshToken();

    const spent = await this.tokens.update(
      { id: found.id, usedAt: IsNull(), revokedAt: IsNull() },
      { usedAt: new Date() },
    );
    if (spent.affected === 1)
      return { userId: found.userId, familyId: found.familyId };

    // Already spent: a race from the same client, or a replayed (possibly stolen) token.
    const current = await this.tokens.findOne({ where: { id: found.id } });
    const usedAt = current?.usedAt?.getTime() ?? 0;
    if (Date.now() - usedAt > REUSE_GRACE_MS) {
      await this.revokeFamily(found.familyId);
      this.logger.warn({
        message: 'refresh token reused; session revoked',
        userId: found.userId,
      });
    }
    throw invalidRefreshToken();
  }

  /** Signs out the session `token` belongs to. Unknown tokens are ignored (RFC 7009). */
  async revoke(token: string): Promise<void> {
    const found = await this.tokens.findOne({
      where: { tokenHash: this.hash(token) },
    });
    if (found) await this.revokeFamily(found.familyId);
  }

  async revokeFamily(familyId: string): Promise<void> {
    await this.tokens.update(
      { familyId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  private hash(token: string): string {
    return createHmac('sha256', this.config.jwt.refreshSecret)
      .update(token)
      .digest('hex');
  }
}
