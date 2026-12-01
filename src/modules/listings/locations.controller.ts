import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator.js';
import { CacheControl } from '../../common/http/cache-control.decorator.js';
import { ApiProblemResponses } from '../../common/swagger/api-problem-responses.decorator.js';
import { DiscoveryLimitQueryDto } from './dto/limit.query.dto.js';
import { ListingsService } from './listings.service.js';

export class PopularLocationDto {
  @ApiProperty({ example: 'Cebu City' }) city: string;
  @ApiProperty() listingCount: number;
}

export class PopularLocationListDto {
  @ApiProperty({ type: [PopularLocationDto] }) data: PopularLocationDto[];
}

/** Popular rental locations for the landing page (FR-017). */
@Public()
@ApiTags('locations')
@CacheControl('public, max-age=60')
@Controller('locations')
export class LocationsController {
  constructor(private readonly listings: ListingsService) {}

  @Get()
  @ApiOperation({
    summary: 'Cities with published listings, most listings first.',
  })
  @ApiOkResponse({ type: PopularLocationListDto })
  @ApiProblemResponses(422)
  async list(
    @Query() query: DiscoveryLimitQueryDto,
  ): Promise<PopularLocationListDto> {
    return { data: await this.listings.popularLocations(query.limit) };
  }
}
