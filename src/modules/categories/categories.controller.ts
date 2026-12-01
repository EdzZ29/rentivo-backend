import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator.js';
import { CacheControl } from '../../common/http/cache-control.decorator.js';
import { ApiProblemResponses } from '../../common/swagger/api-problem-responses.decorator.js';
import { CategoriesService } from './categories.service.js';
import {
  CategoryDto,
  CategoryListDto,
  ListCategoriesQueryDto,
} from './dto/category.dto.js';

/** Public category tree for browse filters and the landing page (FR-004). */
@Public()
@ApiTags('categories')
@CacheControl('public, max-age=60')
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @ApiOperation({
    summary:
      'Active categories in display order (or most popular first) with subcategories, attributes and listing counts.',
  })
  @ApiOkResponse({ type: CategoryListDto })
  @ApiProblemResponses(422)
  async list(@Query() query: ListCategoriesQueryDto): Promise<CategoryListDto> {
    return { data: await this.categories.list(query.sort, query.limit) };
  }

  @Get(':idOrSlug')
  @ApiOperation({ summary: 'One active category by id or slug.' })
  @ApiOkResponse({ type: CategoryDto })
  @ApiProblemResponses(404)
  findOne(@Param('idOrSlug') idOrSlug: string): Promise<CategoryDto> {
    return this.categories.findOne(idOrSlug);
  }
}
