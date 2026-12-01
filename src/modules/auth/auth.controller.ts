import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { Public } from '../../common/decorators/public.decorator.js';
import { CacheControl } from '../../common/http/cache-control.decorator.js';
import { ApiProblemResponses } from '../../common/swagger/api-problem-responses.decorator.js';
import { AuthService } from './auth.service.js';
import { PlatformRole } from './entities/user-role.entity.js';
import {
  AuthSessionDto,
  AuthUserDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
} from './dto/auth.dto.js';

/** Sign-in endpoints are throttled harder than the default: 10 attempts per minute per client. */
const AUTH_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

@ApiTags('auth')
@CacheControl('no-store')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  @Throttle(AUTH_THROTTLE)
  @ApiOperation({
    summary: 'Create an account (renter, optionally owner) and sign in.',
  })
  @ApiCreatedResponse({ type: AuthSessionDto })
  @ApiProblemResponses(409, 422, 429)
  register(
    @Body() body: RegisterDto,
    @Headers('user-agent') userAgent?: string,
  ): Promise<AuthSessionDto> {
    return this.auth.register(body, userAgent ?? null);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  @Throttle(AUTH_THROTTLE)
  @ApiOperation({ summary: 'Sign in with email and password.' })
  @ApiOkResponse({ type: AuthSessionDto })
  @ApiProblemResponses(401, 403, 422, 429)
  login(
    @Body() body: LoginDto,
    @Headers('user-agent') userAgent?: string,
  ): Promise<AuthSessionDto> {
    return this.auth.login(body, userAgent ?? null);
  }

  @Public()
  @Post('admin/login')
  @HttpCode(200)
  @Throttle(AUTH_THROTTLE)
  @ApiOperation({
    summary:
      'Administrator sign-in. Only accounts with the ADMIN role can sign in here; any other account gets 401 INVALID_CREDENTIALS.',
  })
  @ApiOkResponse({ type: AuthSessionDto })
  @ApiProblemResponses(401, 403, 422, 429)
  adminLogin(
    @Body() body: LoginDto,
    @Headers('user-agent') userAgent?: string,
  ): Promise<AuthSessionDto> {
    return this.auth.login(body, userAgent ?? null, {
      requireRole: PlatformRole.ADMIN,
    });
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Exchange a refresh token for a new token pair (the old one is spent).',
  })
  @ApiOkResponse({ type: AuthSessionDto })
  @ApiProblemResponses(401, 422)
  refresh(
    @Body() body: RefreshTokenDto,
    @Headers('user-agent') userAgent?: string,
  ): Promise<AuthSessionDto> {
    return this.auth.refresh(body.refreshToken, userAgent ?? null);
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Sign out the session the refresh token belongs to.',
  })
  @ApiNoContentResponse()
  @ApiProblemResponses(422)
  async logout(@Body() body: RefreshTokenDto): Promise<void> {
    await this.auth.logout(body.refreshToken);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'The signed-in user with roles and affiliate application status.',
  })
  @ApiOkResponse({ type: AuthUserDto })
  @ApiProblemResponses(401)
  me(@Req() req: Request): Promise<AuthUserDto> {
    return this.auth.toAuthUser(req.user!);
  }
}
