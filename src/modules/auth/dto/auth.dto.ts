import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { AffiliateApplicationStatus } from '../entities/affiliate-application.entity.js';
import { PlatformRole } from '../entities/user-role.entity.js';

const optional = () => ValidateIf((_, value: unknown) => value !== undefined);
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const normalizeEmail = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/** Roles a person can pick at sign-up. CUSTOMER is always granted; AFFILIATE comes from an approved application (affiliates module). */
export const SIGN_UP_ROLES = [
  PlatformRole.CUSTOMER,
  PlatformRole.PROVIDER,
] as const;
export type SignUpRole = (typeof SIGN_UP_ROLES)[number];

export class RegisterDto {
  @ApiProperty({ maxLength: 254, example: 'juan@example.com' })
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty({
    minLength: 8,
    maxLength: 128,
    description: 'At least 8 characters, with a letter and a number.',
  })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(/[A-Za-z]/, { message: 'password must contain a letter' })
  @Matches(/\d/, { message: 'password must contain a number' })
  password: string;

  @ApiProperty({ minLength: 2, maxLength: 100, example: 'Juan dela Cruz' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  fullName: string;

  @ApiPropertyOptional({
    enum: SIGN_UP_ROLES,
    isArray: true,
    default: [PlatformRole.CUSTOMER],
    description:
      'CUSTOMER (renter) is always granted; add PROVIDER to list rentals as an owner.',
  })
  @optional()
  @IsArray()
  @ArrayMaxSize(SIGN_UP_ROLES.length)
  @ArrayUnique()
  @IsIn(SIGN_UP_ROLES, { each: true })
  roles?: SignUpRole[];

  @ApiPropertyOptional({
    maxLength: 40,
    example: 'professional',
    description:
      'Owners only (roles include PROVIDER), optional: the partner plan to join at sign-up (needs acceptPartnerTerms). Must be open (AVAILABLE). With acceptPartnerTerms alone, the recommended open plan.',
  })
  @optional()
  @IsString()
  @Matches(/^[a-z0-9-]{1,40}$/, { message: 'planCode must be a plan code' })
  planCode?: string;

  @ApiPropertyOptional({
    description:
      'Owners only, optional: true when the owner accepts that Rentivo charges a commission on each completed booking and that the plan is governed by a partner agreement (contract) setting the rate. Required when planCode is sent. Owners who skip it join a plan later from the dashboard (POST /partner-subscriptions/me).',
  })
  @optional()
  @IsBoolean()
  acceptPartnerTerms?: boolean;
}

export class LoginDto {
  @ApiProperty({ example: 'juan@example.com' })
  @Transform(normalizeEmail)
  @IsString()
  @MaxLength(254)
  email: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password: string;
}

export class RefreshTokenDto {
  @ApiProperty({
    description: 'The refresh token from sign-in or the previous refresh.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  refreshToken: string;
}

export class AuthUserDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  email: string;

  @ApiProperty()
  fullName: string;

  @ApiProperty({ enum: PlatformRole, isArray: true })
  roles: PlatformRole[];

  @ApiProperty({
    enum: AffiliateApplicationStatus,
    nullable: true,
    description:
      'Status of the affiliate application, or null when the user never applied.',
  })
  affiliateStatus: AffiliateApplicationStatus | null;
}

export class AuthSessionDto {
  @ApiProperty({
    description: 'Short-lived bearer token for `Authorization: Bearer`.',
  })
  accessToken: string;

  @ApiProperty({ enum: ['Bearer'] })
  tokenType: 'Bearer';

  @ApiProperty({
    description: 'Access token lifetime in seconds.',
    example: 900,
  })
  expiresIn: number;

  @ApiProperty({
    description:
      'Opaque, single-use refresh token. Web clients keep it in an httpOnly cookie on their own server; never in JS-readable storage.',
  })
  refreshToken: string;

  @ApiProperty({
    description: 'Refresh token lifetime in seconds.',
    example: 604800,
  })
  refreshExpiresIn: number;

  @ApiProperty({ type: AuthUserDto })
  user: AuthUserDto;
}
