import { Controller, Get, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { CacheControl } from '../../common/http/cache-control.decorator.js';
import { ApiProblemResponses } from '../../common/swagger/api-problem-responses.decorator.js';
import { PartnerSubscriptionDto } from './dto/partner-subscription.dto.js';
import { SubscriptionsService } from './subscriptions.service.js';

/** The signed-in owner's own partner plan (owner dashboard). */
@ApiTags('subscriptions')
@ApiBearerAuth()
@CacheControl('no-store')
@Controller('partner-subscriptions')
export class PartnerSubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @Get('me')
  @ApiOperation({
    operationId: 'getMyPartnerSubscription',
    summary:
      "The signed-in owner's partner plan and agreement status (no commission rate).",
  })
  @ApiOkResponse({ type: PartnerSubscriptionDto })
  @ApiProblemResponses(401, 404)
  findMine(@Req() req: Request): Promise<PartnerSubscriptionDto> {
    return this.subscriptions.findMine(req.user!.id);
  }
}
