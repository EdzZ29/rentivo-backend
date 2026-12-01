import { resolve } from 'node:path';
import type { LogLevel } from '@nestjs/common';
import {
  type EnvironmentVariables,
  type NodeEnvironment,
  validate,
} from './environment.js';

export type TrustProxy = boolean | number | string;

const LOG_LEVELS: Record<EnvironmentVariables['LOG_LEVEL'], LogLevel[]> = {
  debug: ['debug', 'log', 'warn', 'error', 'fatal'],
  log: ['log', 'warn', 'error', 'fatal'],
  warn: ['warn', 'error', 'fatal'],
  error: ['error', 'fatal'],
};

const parseTrustProxy = (value: string): TrustProxy => {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
};

/**
 * Typed, grouped access to the validated configuration. The rest of the code never reads
 * `process.env` directly (research R6). Instances are immutable.
 */
export class AppConfig {
  readonly app: { env: NodeEnvironment; port: number; isProduction: boolean };
  readonly database: {
    host: string;
    port: number;
    name: string;
    user: string;
    password: string;
    ssl: boolean;
    poolMax: number;
    connectRetries: number;
    connectRetryDelayMs: number;
  };
  readonly cors: { origins: string[] };
  readonly jwt: {
    secret: string;
    refreshSecret: string;
    expiresIn: string;
    refreshExpiresIn: string;
  };
  readonly throttle: { ttlMs: number; limit: number };
  readonly http: {
    trustProxy: TrustProxy;
    bodyLimit: string;
    shutdownGraceMs: number;
  };
  readonly swagger: { enabled: boolean };
  readonly log: { format: 'json' | 'pretty'; levels: LogLevel[] };
  /** Public media: absolute folder on disk and the public base URL (no trailing slash). */
  readonly media: { root: string; publicBaseUrl: string };
  /**
   * Outgoing email. `smtp` is null when no account is configured: emails are then logged, not
   * sent. `teamAddress` receives partner-agreement requests (null when unknown).
   */
  readonly mail: {
    smtp: { host: string; port: number; user: string; password: string } | null;
    fromName: string;
    fromAddress: string;
    teamAddress: string | null;
    /** Where links in emails point (FRONTEND_URL, no trailing slash). */
    frontendUrl: string;
  };

  constructor(env: EnvironmentVariables) {
    const isProduction = env.NODE_ENV === 'production';
    this.app = { env: env.NODE_ENV, port: env.PORT, isProduction };
    this.database = {
      host: env.DATABASE_HOST,
      port: env.DATABASE_PORT,
      name: env.DATABASE_NAME,
      user: env.DATABASE_USER,
      password: env.DATABASE_PASSWORD,
      ssl: env.DATABASE_SSL,
      poolMax: env.DATABASE_POOL_MAX,
      connectRetries: env.DATABASE_CONNECT_RETRIES,
      connectRetryDelayMs: env.DATABASE_CONNECT_RETRY_DELAY_MS,
    };
    this.cors = {
      origins: (env.CORS_ORIGINS ?? env.FRONTEND_URL)
        .split(',')
        .map((origin) => origin.trim().replace(/\/$/, '')),
    };
    this.jwt = {
      secret: env.JWT_SECRET,
      refreshSecret: env.JWT_REFRESH_SECRET,
      expiresIn: env.JWT_EXPIRES_IN,
      refreshExpiresIn: env.JWT_REFRESH_EXPIRES_IN,
    };
    this.throttle = { ttlMs: env.THROTTLE_TTL_MS, limit: env.THROTTLE_LIMIT };
    this.http = {
      trustProxy: parseTrustProxy(env.TRUST_PROXY),
      bodyLimit: env.BODY_LIMIT,
      shutdownGraceMs: env.SHUTDOWN_GRACE_MS,
    };
    this.swagger = { enabled: env.SWAGGER_ENABLED ?? !isProduction };
    this.log = {
      format: env.LOG_FORMAT ?? (isProduction ? 'json' : 'pretty'),
      levels: LOG_LEVELS[env.LOG_LEVEL],
    };
    this.media = {
      root: resolve(env.MEDIA_ROOT),
      publicBaseUrl: env.PUBLIC_BASE_URL.replace(/\/+$/, ''),
    };
    this.mail = {
      smtp:
        env.MAIL_SMTP_USER && env.MAIL_SMTP_PASSWORD
          ? {
              host: env.MAIL_SMTP_HOST,
              port: env.MAIL_SMTP_PORT,
              user: env.MAIL_SMTP_USER,
              // Gmail shows App Passwords in groups of four; the spaces are not part of it.
              password: env.MAIL_SMTP_PASSWORD.replace(/\s+/g, ''),
            }
          : null,
      fromName: env.MAIL_FROM_NAME,
      fromAddress: env.MAIL_SMTP_USER ?? 'no-reply@rentivo.local',
      teamAddress: env.MAIL_TEAM_ADDRESS ?? env.MAIL_SMTP_USER ?? null,
      frontendUrl: env.FRONTEND_URL.replace(/\/+$/, ''),
    };
    Object.freeze(this);
  }

  /** Validates the given raw environment (default: `process.env`) and builds the config. */
  static fromEnvironment(
    raw: Record<string, unknown> = process.env,
  ): AppConfig {
    return new AppConfig(validate(raw));
  }
}
