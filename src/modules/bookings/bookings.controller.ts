import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../../common/decorators/public.decorator.js';
import { CacheControl } from '../../common/http/cache-control.decorator.js';
import { ApiProblemResponses } from '../../common/swagger/api-problem-responses.decorator.js';
import { BookingNotifier } from './booking.mail.js';
import { BookingsService } from './bookings.service.js';
import {
  BookingDto,
  BookingListDto,
  BookingPeriodDto,
  BookingQuoteDto,
  CreateBookingDto,
} from './dto/booking.dto.js';

/** Renters' bookings: price quotes, booking requests, and their own bookings. */
@ApiTags('bookings')
@CacheControl('no-store')
@Controller('bookings')
export class BookingsController {
  constructor(
    private readonly bookings: BookingsService,
    private readonly notifier: BookingNotifier,
  ) {}

  @Public()
  @Post('quote')
  @HttpCode(200)
  @ApiOperation({
    operationId: 'quoteBooking',
    summary:
      'Price a rental period for a listing, and whether a unit is free then.',
  })
  @ApiOkResponse({ type: BookingQuoteDto })
  @ApiProblemResponses(404, 422)
  quote(@Body() body: BookingPeriodDto): Promise<BookingQuoteDto> {
    return this.bookings.quote(body);
  }

  @Post()
  @ApiBearerAuth()
  @ApiOperation({
    operationId: 'createBooking',
    summary:
      "Request to book: the period, contact, the category's booking details and the payment method. The owner confirms it.",
  })
  @ApiCreatedResponse({ type: BookingDto })
  @ApiProblemResponses(401, 404, 409, 422)
  async create(
    @Req() req: Request,
    @Body() body: CreateBookingDto,
  ): Promise<BookingDto> {
    const booking = await this.bookings.create(req.user!, body);
    this.notifier.requested(booking.reference);
    return booking;
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({
    operationId: 'listMyBookings',
    summary: "The signed-in renter's bookings, newest first.",
  })
  @ApiOkResponse({ type: BookingListDto })
  @ApiProblemResponses(401)
  async listMine(@Req() req: Request): Promise<BookingListDto> {
    return { data: await this.bookings.listMine(req.user!) };
  }

  @Get('me/:reference')
  @ApiBearerAuth()
  @ApiOperation({
    operationId: 'getMyBooking',
    summary: 'One of the signed-in renter’s bookings.',
  })
  @ApiOkResponse({ type: BookingDto })
  @ApiProblemResponses(401, 404)
  findMine(
    @Req() req: Request,
    @Param('reference') reference: string,
  ): Promise<BookingDto> {
    return this.bookings.findMine(req.user!, reference);
  }
}
