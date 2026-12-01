import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CacheControl } from '../../common/http/cache-control.decorator.js';
import { ApiProblemResponses } from '../../common/swagger/api-problem-responses.decorator.js';
import {
  OwnerListingDto,
  OwnerListingInputDto,
  OwnerListingListDto,
} from './dto/owner-listing.dto.js';
import {
  OwnerProfileDto,
  UpsertOwnerProfileDto,
} from './dto/owner-profile.dto.js';
import { OwnerService } from './owner.service.js';

/** The signed-in owner's profile and listings (owner dashboard). PROVIDER accounts only. */
@ApiTags('owner')
@ApiBearerAuth()
@CacheControl('no-store')
@Controller('owner')
export class OwnerController {
  constructor(private readonly owner: OwnerService) {}

  @Get('profile')
  @ApiOperation({
    operationId: 'getOwnerProfile',
    summary: "The signed-in owner's public profile.",
  })
  @ApiOkResponse({ type: OwnerProfileDto })
  @ApiProblemResponses(401, 403, 404)
  getProfile(@Req() req: Request): Promise<OwnerProfileDto> {
    return this.owner.getProfile(req.user!);
  }

  @Put('profile')
  @ApiOperation({
    operationId: 'upsertOwnerProfile',
    summary:
      "Create (201) or update (200) the signed-in owner's public profile.",
  })
  @ApiOkResponse({ type: OwnerProfileDto, description: 'Profile updated.' })
  @ApiCreatedResponse({
    type: OwnerProfileDto,
    description: 'Profile created.',
  })
  @ApiProblemResponses(401, 403, 422)
  async upsertProfile(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() body: UpsertOwnerProfileDto,
  ): Promise<OwnerProfileDto> {
    const { profile, created } = await this.owner.upsertProfile(
      req.user!,
      body,
    );
    res.status(created ? 201 : 200);
    return profile;
  }

  @Get('listings')
  @ApiOperation({
    operationId: 'listOwnerListings',
    summary:
      "The signed-in owner's listings in every status, recently changed first.",
  })
  @ApiOkResponse({ type: OwnerListingListDto })
  @ApiProblemResponses(401, 403)
  async listListings(@Req() req: Request): Promise<OwnerListingListDto> {
    return { data: await this.owner.listListings(req.user!) };
  }

  @Post('listings')
  @ApiOperation({
    operationId: 'createOwnerListing',
    summary:
      'Create a listing (details, pricing, rental rules) as a draft or for review.',
  })
  @ApiCreatedResponse({ type: OwnerListingDto })
  @ApiProblemResponses(401, 403, 404, 409, 422)
  createListing(
    @Req() req: Request,
    @Body() body: OwnerListingInputDto,
  ): Promise<OwnerListingDto> {
    return this.owner.createListing(req.user!, body);
  }

  @Get('listings/:id')
  @ApiOperation({
    operationId: 'getOwnerListing',
    summary: 'One of the signed-in owner’s listings.',
  })
  @ApiOkResponse({ type: OwnerListingDto })
  @ApiProblemResponses(401, 403, 404)
  getListing(
    @Req() req: Request,
    @Param('id') id: string,
  ): Promise<OwnerListingDto> {
    return this.owner.getListing(req.user!, id);
  }

  @Put('listings/:id')
  @ApiOperation({
    operationId: 'updateOwnerListing',
    summary:
      'Replace a draft or pending listing (published listings are changed through support).',
  })
  @ApiOkResponse({ type: OwnerListingDto })
  @ApiProblemResponses(401, 403, 404, 409, 422)
  updateListing(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: OwnerListingInputDto,
  ): Promise<OwnerListingDto> {
    return this.owner.updateListing(req.user!, id, body);
  }

  @Delete('listings/:id')
  @HttpCode(204)
  @ApiOperation({
    operationId: 'deleteOwnerListing',
    summary: 'Delete a draft or pending listing.',
  })
  @ApiNoContentResponse({ description: 'Deleted.' })
  @ApiProblemResponses(401, 403, 404, 409)
  deleteListing(@Req() req: Request, @Param('id') id: string): Promise<void> {
    return this.owner.deleteListing(req.user!, id);
  }
}
