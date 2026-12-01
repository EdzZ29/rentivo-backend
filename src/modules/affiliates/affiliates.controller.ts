import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { CacheControl } from '../../common/http/cache-control.decorator.js';
import { ApiProblemResponses } from '../../common/swagger/api-problem-responses.decorator.js';
import { AffiliatesService } from './affiliates.service.js';
import {
  AffiliateApplicationDto,
  CreateAffiliateApplicationDto,
} from './dto/affiliate-application.dto.js';

/** The signed-in user's own affiliate application (any signed-in user may apply). */
@ApiTags('affiliates')
@ApiBearerAuth()
@CacheControl('no-store')
@Controller('affiliates/applications')
export class AffiliatesController {
  constructor(private readonly affiliates: AffiliatesService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Apply to the affiliate program. The application is PENDING until an admin reviews it.',
  })
  @ApiCreatedResponse({ type: AffiliateApplicationDto })
  @ApiProblemResponses(401, 409, 422, 429)
  apply(
    @Req() req: Request,
    @Body() body: CreateAffiliateApplicationDto,
  ): Promise<AffiliateApplicationDto> {
    return this.affiliates.apply(req.user!.id, body);
  }

  @Get('me')
  @ApiOperation({ summary: "The signed-in user's affiliate application." })
  @ApiOkResponse({ type: AffiliateApplicationDto })
  @ApiProblemResponses(401, 404)
  findMine(@Req() req: Request): Promise<AffiliateApplicationDto> {
    return this.affiliates.findMine(req.user!.id);
  }
}
