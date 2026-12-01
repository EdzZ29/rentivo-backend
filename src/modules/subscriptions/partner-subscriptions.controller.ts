import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { CacheControl } from '../../common/http/cache-control.decorator.js';
import { ApiProblemResponses } from '../../common/swagger/api-problem-responses.decorator.js';
import {
  JoinPartnerPlanDto,
  PartnerSubscriptionDto,
} from './dto/partner-subscription.dto.js';
import { PartnerAgreementNotifier } from './partner-agreement.mail.js';
import { SubscriptionsService } from './subscriptions.service.js';

/** The signed-in owner's own partner plan (owner dashboard). */
@ApiTags('subscriptions')
@ApiBearerAuth()
@CacheControl('no-store')
@Controller('partner-subscriptions')
export class PartnerSubscriptionsController {
  constructor(
    private readonly subscriptions: SubscriptionsService,
    private readonly agreementMail: PartnerAgreementNotifier,
  ) {}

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

  @Post('me')
  @ApiOperation({
    operationId: 'joinPartnerPlan',
    summary:
      'Become a partner: join a plan and accept the commission and partner agreement (contract) terms. Emails the owner and the Rentivo team about the agreement.',
  })
  @ApiCreatedResponse({ type: PartnerSubscriptionDto })
  @ApiProblemResponses(401, 403, 409, 422)
  async join(
    @Req() req: Request,
    @Body() body: JoinPartnerPlanDto,
  ): Promise<PartnerSubscriptionDto> {
    const user = req.user!;
    const { subscription, plan } = await this.subscriptions.join(user, body);
    this.agreementMail.newOwner(
      { fullName: user.fullName, email: user.email },
      plan,
    );
    return subscription;
  }
}
