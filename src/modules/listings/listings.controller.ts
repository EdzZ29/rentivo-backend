import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator.js';
import { CacheControl } from '../../common/http/cache-control.decorator.js';
import { ApiProblemResponses } from '../../common/swagger/api-problem-responses.decorator.js';
import {
  DiscoveryLimitQueryDto,
  SimilarLimitQueryDto,
} from './dto/limit.query.dto.js';
import {
  ListingCardListDto,
  ListingDetailDto,
  SearchListingsResponseDto,
} from './dto/listing.dto.js';
import { ListingsService } from './listings.service.js';
import { SearchListingsQueryDto } from './search/search-listings.query.dto.js';

/**
 * Public listing endpoints (contracts/openapi.yaml). Static routes are declared before
 * `:idOrSlug` so `featured`, `recommended` and `recent` never resolve as slugs.
 */
@Public()
@ApiTags('listings')
@Controller('listings')
export class ListingsController {
  constructor(private readonly listings: ListingsService) {}

  @Get()
  @CacheControl('public, max-age=30')
  @ApiOperation({
    summary:
      'Search published listings with filters, sort, pagination and facets.',
  })
  @ApiOkResponse({ type: SearchListingsResponseDto })
  @ApiProblemResponses(422)
  search(
    @Query() query: SearchListingsQueryDto,
  ): Promise<SearchListingsResponseDto> {
    return this.listings.search(query);
  }

  // --- Landing page discovery (FR-017): static routes before :idOrSlug. ---

  @Get('featured')
  @CacheControl('public, max-age=60')
  @ApiOperation({ summary: 'Featured listings.' })
  @ApiOkResponse({ type: ListingCardListDto })
  @ApiProblemResponses(422)
  async featured(
    @Query() query: DiscoveryLimitQueryDto,
  ): Promise<ListingCardListDto> {
    return { data: await this.listings.featured(query.limit) };
  }

  @Get('recommended')
  @CacheControl('public, max-age=60')
  @ApiOperation({
    summary: 'Available listings ranked by review-weighted rating.',
  })
  @ApiOkResponse({ type: ListingCardListDto })
  @ApiProblemResponses(422)
  async recommended(
    @Query() query: DiscoveryLimitQueryDto,
  ): Promise<ListingCardListDto> {
    return { data: await this.listings.recommended(query.limit) };
  }

  @Get('recent')
  @CacheControl('public, max-age=60')
  @ApiOperation({ summary: 'Newest published listings first.' })
  @ApiOkResponse({ type: ListingCardListDto })
  @ApiProblemResponses(422)
  async recent(
    @Query() query: DiscoveryLimitQueryDto,
  ): Promise<ListingCardListDto> {
    return { data: await this.listings.recent(query.limit) };
  }

  // --- Parameter routes last: static paths above must win (research R9). ---

  @Get(':idOrSlug')
  @CacheControl('public, max-age=30')
  @ApiOperation({ summary: 'Full public listing detail by id or slug.' })
  @ApiOkResponse({ type: ListingDetailDto })
  @ApiProblemResponses(404)
  findOne(@Param('idOrSlug') idOrSlug: string): Promise<ListingDetailDto> {
    return this.listings.findPublic(idOrSlug);
  }

  @Get(':idOrSlug/similar')
  @CacheControl('public, max-age=60')
  @ApiOperation({
    summary:
      'Up to 8 similar listings (same category, preferring subcategory and price).',
  })
  @ApiOkResponse({ type: ListingCardListDto })
  @ApiProblemResponses(404, 422)
  async similar(
    @Param('idOrSlug') idOrSlug: string,
    @Query() query: SimilarLimitQueryDto,
  ): Promise<ListingCardListDto> {
    return { data: await this.listings.similar(idOrSlug, query.limit) };
  }
}
