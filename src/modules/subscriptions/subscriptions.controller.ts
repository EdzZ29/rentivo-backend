import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator.js';
import { CacheControl } from '../../common/http/cache-control.decorator.js';
import { SubscriptionPlanListDto } from './dto/subscription-plan.dto.js';
import { SubscriptionsService } from './subscriptions.service.js';

/** Public partner plans for the partners page and owner sign-up. */
@Public()
@ApiTags('subscriptions')
@CacheControl('public, max-age=60')
@Controller('subscription-plans')
export class SubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @Get()
  @ApiOperation({
    operationId: 'listSubscriptionPlans',
    summary:
      'Partner plans on offer or announced, in display order: price, commission per completed booking and features.',
  })
  @ApiOkResponse({ type: SubscriptionPlanListDto })
  async list(): Promise<SubscriptionPlanListDto> {
    return { data: await this.subscriptions.listPublic() };
  }
}
