import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator.js';
import { CacheControl } from '../../common/http/cache-control.decorator.js';
import { ApiProblemResponses } from '../../common/swagger/api-problem-responses.decorator.js';
import { ProviderProfileDto } from '../listings/dto/listing.dto.js';
import {
  ListProvidersQueryDto,
  ProviderProfileListDto,
} from './dto/list-providers.query.dto.js';
import { ProvidersService } from './providers.service.js';

/**
 * Public provider profiles (FR-018). The provider's listings (`/providers/:idOrSlug/listings`)
 * are served by the listings module, which depends on this one.
 */
@Public()
@ApiTags('providers')
@CacheControl('public, max-age=60')
@Controller('providers')
export class ProvidersController {
  constructor(private readonly providers: ProvidersService) {}

  @Get()
  @ApiOperation({
    summary:
      'Active providers with at least one published listing (landing page).',
  })
  @ApiOkResponse({ type: ProviderProfileListDto })
  @ApiProblemResponses(422)
  async list(
    @Query() query: ListProvidersQueryDto,
  ): Promise<ProviderProfileListDto> {
    return { data: await this.providers.list(query.verifiedOnly, query.limit) };
  }

  @Get(':idOrSlug')
  @ApiOperation({ summary: 'Public provider profile by id or slug.' })
  @ApiOkResponse({ type: ProviderProfileDto })
  @ApiProblemResponses(404)
  findOne(@Param('idOrSlug') idOrSlug: string): Promise<ProviderProfileDto> {
    return this.providers.findPublic(idOrSlug);
  }
}
