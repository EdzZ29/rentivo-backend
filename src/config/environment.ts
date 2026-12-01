import { plainToInstance, Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsString,
  IsUrl,
  Matches,
  Max,
  Min,
  ValidateIf,
  validateSync,
  type ValidationError,
} from 'class-validator';
import type { IsURLOptions } from 'validator';

/** Strict boolean parsing: only true/false/1/0 are accepted; anything else fails validation. */
const toBoolean = ({ value }: { value: unknown }): unknown => {
  if (typeof value !== 'string') return value;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') return true;
  if (normalized === 'false' || normalized === '0') return false;
  return value;
};

const IsBooleanValue = () =>
  IsIn([true, false], { message: '$property must be true, false, 1 or 0' });

const optional = () => ValidateIf((_, value: unknown) => value !== undefined);

const URL_OPTIONS: IsURLOptions = {
  protocols: ['http', 'https'],
  require_protocol: true,
  require_tld: false,
};

export const NODE_ENVIRONMENTS = ['development', 'test', 'production'] as const;
export type NodeEnvironment = (typeof NODE_ENVIRONMENTS)[number];

/**
 * Every runtime setting of the API (data-model.md §1). Values come only from the process
 * environment; defaults are the property initializers. Secrets are never echoed in errors.
 */
export class EnvironmentVariables {
  @IsIn(NODE_ENVIRONMENTS)
  NODE_ENV: NodeEnvironment = 'development';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT = 4000;

  @IsString()
  @IsNotEmpty()
  DATABASE_HOST: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  DATABASE_PORT = 3000;

  @IsString()
  @IsNotEmpty()
  DATABASE_NAME: string;

  @IsString()
  @IsNotEmpty()
  DATABASE_USER: string;

  @IsString()
  @IsNotEmpty()
  DATABASE_PASSWORD: string;

  @Transform(toBoolean)
  @IsBooleanValue()
  DATABASE_SSL = false;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  DATABASE_POOL_MAX = 10;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  DATABASE_CONNECT_RETRIES = 10;

  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(60000)
  DATABASE_CONNECT_RETRY_DELAY_MS = 3000;

  @IsUrl(URL_OPTIONS)
  FRONTEND_URL = 'http://localhost:3001';

  /** Public origin of this API; used to build absolute media URLs for web and mobile clients. */
  @IsUrl(URL_OPTIONS)
  PUBLIC_BASE_URL = 'http://localhost:4000';

  /** Folder served read-only at /media (relative to the working directory or absolute). */
  @IsString()
  @IsNotEmpty()
  MEDIA_ROOT = 'storage/public';

  /** Comma-separated list of allowed browser origins; defaults to FRONTEND_URL. */
  @optional()
  @IsString()
  CORS_ORIGINS?: string;

  @IsString()
  @IsNotEmpty()
  JWT_SECRET: string;

  @IsString()
  @IsNotEmpty()
  JWT_REFRESH_SECRET: string;

  @Matches(/^\d+[smhd]$/, {
    message: '$property must be a duration such as 15m or 7d',
  })
  JWT_EXPIRES_IN = '15m';

  @Matches(/^\d+[smhd]$/, {
    message: '$property must be a duration such as 15m or 7d',
  })
  JWT_REFRESH_EXPIRES_IN = '7d';

  @Type(() => Number)
  @IsInt()
  @Min(1000)
  @Max(3600000)
  THROTTLE_TTL_MS = 60000;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  THROTTLE_LIMIT = 100;

  /** Express `trust proxy`: false, true, a hop count, or an address/subnet list. */
  @IsString()
  TRUST_PROXY = 'false';

  @Matches(/^\d+(b|kb|mb)$/, {
    message: '$property must be a size such as 512kb or 1mb',
  })
  BODY_LIMIT = '1mb';

  /** Defaults to true outside production and false in production (see AppConfig). */
  @optional()
  @Transform(toBoolean)
  @IsBooleanValue()
  SWAGGER_ENABLED?: boolean;

  /** Defaults to json in production and pretty elsewhere (see AppConfig). */
  @optional()
  @IsIn(['json', 'pretty'])
  LOG_FORMAT?: 'json' | 'pretty';

  @IsIn(['debug', 'log', 'warn', 'error'])
  LOG_LEVEL: 'debug' | 'log' | 'warn' | 'error' = 'log';

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(30000)
  SHUTDOWN_GRACE_MS = 1000;

  /** Outgoing email (Gmail SMTP for now). Without user and password, emails are only logged. */
  @IsString()
  @IsNotEmpty()
  MAIL_SMTP_HOST = 'smtp.gmail.com';

  /** 465 = TLS from the start; 587 = STARTTLS. */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  MAIL_SMTP_PORT = 465;

  /** The sending account, e.g. the Rentivo Gmail address. */
  @optional()
  @IsEmail()
  MAIL_SMTP_USER?: string;

  /** For Gmail: a 16-character App Password (Google Account → Security → App passwords). */
  @optional()
  @IsString()
  @IsNotEmpty()
  MAIL_SMTP_PASSWORD?: string;

  @IsString()
  @IsNotEmpty()
  MAIL_FROM_NAME = 'Rentivo';

  /** Inbox that receives partner-agreement requests and owner replies; defaults to MAIL_SMTP_USER. */
  @optional()
  @IsEmail()
  MAIL_TEAM_ADDRESS?: string;

  @optional()
  @IsString()
  OBSERVE_APP_KEY?: string;

  @optional()
  @IsString()
  OBSERVE_APP_SECRET?: string;
}

const PLACEHOLDER_SECRETS = new Set([
  'change_me',
  'changeme',
  'secret',
  'your_secret',
]);
const MIN_PRODUCTION_SECRET_LENGTH = 32;

/** Cross-field and list rules that decorators cannot express. Returns `KEY: reason` lines. */
const crossFieldProblems = (env: EnvironmentVariables): string[] => {
  const problems: string[] = [];

  if (env.CORS_ORIGINS !== undefined) {
    const origins = env.CORS_ORIGINS.split(',').map((origin) => origin.trim());
    const invalid = origins.some(
      (origin) =>
        origin === '' ||
        origin.includes('*') ||
        !/^https?:\/\/[^\s/]+$/.test(origin),
    );
    if (invalid) {
      problems.push(
        'CORS_ORIGINS: must be a comma-separated list of http(s) origins without *',
      );
    }
  }

  if (
    (env.MAIL_SMTP_USER === undefined) !==
    (env.MAIL_SMTP_PASSWORD === undefined)
  ) {
    problems.push(
      'MAIL_SMTP_PASSWORD: set MAIL_SMTP_USER and MAIL_SMTP_PASSWORD together',
    );
  }

  if (env.NODE_ENV === 'production') {
    for (const key of ['JWT_SECRET', 'JWT_REFRESH_SECRET'] as const) {
      const value = env[key];
      if (typeof value !== 'string') continue;
      if (PLACEHOLDER_SECRETS.has(value.toLowerCase())) {
        problems.push(`${key}: must not be a placeholder value in production`);
      } else if (value.length < MIN_PRODUCTION_SECRET_LENGTH) {
        problems.push(
          `${key}: must be at least ${MIN_PRODUCTION_SECRET_LENGTH} characters in production`,
        );
      }
    }
    if (env.JWT_SECRET && env.JWT_SECRET === env.JWT_REFRESH_SECRET) {
      problems.push(
        'JWT_REFRESH_SECRET: must differ from JWT_SECRET in production',
      );
    }
  }

  return problems;
};

const describeErrors = (errors: ValidationError[]): string[] =>
  errors.map((error) => {
    // class-validator's built-in messages never contain the value; custom ones above don't either.
    const reasons = Object.values(error.constraints ?? {}).join('; ');
    return `${error.property}: ${reasons || 'is invalid'}`;
  });

export class EnvironmentValidationError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid environment configuration:\n  - ${problems.join('\n  - ')}`);
    this.name = 'EnvironmentValidationError';
  }
}

/**
 * Validates raw environment variables. Empty strings count as "not set" so defaults apply and
 * required keys are reported. Throws EnvironmentValidationError naming every invalid key.
 */
export function validate(raw: Record<string, unknown>): EnvironmentVariables {
  const present = Object.fromEntries(
    Object.entries(raw).filter(
      ([, value]) => value !== undefined && value !== '',
    ),
  );
  const env = plainToInstance(EnvironmentVariables, present, {
    exposeDefaultValues: true,
  });
  const errors = validateSync(env, {
    skipMissingProperties: false,
    forbidUnknownValues: true,
  });
  const problems = [...describeErrors(errors), ...crossFieldProblems(env)];
  if (problems.length > 0) throw new EnvironmentValidationError(problems);
  return env;
}
