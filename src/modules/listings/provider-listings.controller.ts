import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator.js';
import { CacheControl } from '../../common/http/cache-control.decorator.js';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto.js';
import { ApiProblemResponses } from '../../common/swagger/api-problem-responses.decorator.js';
import { ListingCardDto, PageMetaResponseDto } from './dto/listing.dto.js';
import { ListingsService } from './listings.service.js';

export class ProviderListingsPageDto {
  @ApiProperty({ type: [ListingCardDto] }) data: ListingCardDto[];
  @ApiProperty({ type: PageMetaResponseDto }) meta: PageMetaResponseDto;
}

/** A provider's published listings, newest first (FR-018, contract `listProviderListings`). */
@Public()
@ApiTags('providers')
@CacheControl('public, max-age=60')
@Controller('providers')
export class ProviderListingsController {
  constructor(private readonly listings: ListingsService) {}

  @Get(':idOrSlug/listings')
  @ApiOperation({ summary: "The provider's published listings, newest first." })
  @ApiOkResponse({ type: ProviderListingsPageDto })
  @ApiProblemResponses(404, 422)
  byProvider(
    @Param('idOrSlug') idOrSlug: string,
    @Query() query: PaginationQueryDto,
  ): Promise<ProviderListingsPageDto> {
    return this.listings.byProvider(idOrSlug, query);
  }
}
