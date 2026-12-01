import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { type DataSource, type EntityManager, In } from 'typeorm';
import { AppException } from '../../common/errors/app.exception.js';
import type { FieldError } from '../../common/errors/problem-details.js';
import { ValidationProblemException } from '../../common/errors/validation-problem.exception.js';
import { mediaUrl } from '../../common/media/media-url.js';
import { Money } from '../../common/money/money.js';
import { AppConfig } from '../../config/app-config.js';
import type { User } from '../auth/entities/user.entity.js';
import {
  displayBookingAnswer,
  validateBookingDetails,
} from '../categories/booking-field-values.js';
import { CategoriesService } from '../categories/categories.service.js';
import type { CategoryBookingField } from '../categories/entities/category-booking-field.entity.js';
import { ListingFee } from '../listings/entities/listing-fee.entity.js';
import { ListingImage } from '../listings/entities/listing-image.entity.js';
import { Listing } from '../listings/entities/listing.entity.js';
import { applyPublicVisibility } from '../listings/listing-visibility.js';
import type {
  BookingDto,
  BookingPeriodDto,
  BookingPriceDto,
  BookingQuoteDto,
  CreateBookingDto,
} from './dto/booking.dto.js';
import {
  Booking,
  BookingStatus,
  HOLDING_STATUSES,
} from './entities/booking.entity.js';
import { isQuoteProblem, quoteRental, type Quote } from './pricing.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Bookings can start at most this far ahead. */
const MAX_LEAD_MS = 366 * 24 * 3_600_000;
/** A few minutes of slack for a start "now" that passes while the renter fills the form. */
const PAST_SLACK_MS = 10 * 60_000;
const REFERENCE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/** "RV-" + 8 characters without look-alikes (0/O, 1/I). */
export function bookingReference(): string {
  const bytes = randomBytes(8);
  let code = '';
  for (const byte of bytes)
    code += REFERENCE_ALPHABET[byte % REFERENCE_ALPHABET.length];
  return `RV-${code}`;
}

const periodError = (field: 'start' | 'end', code: string, message: string) =>
  new ValidationProblemException([{ field, code, message }]);

function priceDto(quote: Quote, currency: string): BookingPriceDto {
  return {
    unit: quote.unit,
    unitCount: quote.unitCount,
    unitPrice: quote.unitPrice.toJSON(),
    rental: quote.rental.toJSON(),
    fees: quote.fees.map((fee) => ({
      name: fee.name,
      chargeType: fee.chargeType,
      amount: Money.of(fee.amount, currency).toJSON(),
    })),
    feesTotal: quote.feesTotal.toJSON(),
    total: quote.total.toJSON(),
    deposit: quote.deposit?.toJSON() ?? null,
  };
}

/**
 * Renters' bookings (request to book): price quotes, availability, and the booking itself with
 * the category's booking details. Payment is to the owner at pick-up for now.
 */
@Injectable()
export class BookingsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly categories: CategoriesService,
    private readonly config: AppConfig,
  ) {}

  async quote(input: BookingPeriodDto): Promise<BookingQuoteDto> {
    const listing = await this.findBookable(input.listing);
    const { start, end } = this.parsePeriod(input);
    const quote = await this.priceFor(
      this.dataSource.manager,
      listing,
      start,
      end,
    );
    const available = await this.isFree(
      this.dataSource.manager,
      listing,
      start,
      end,
    );
    return {
      start: start.toISOString(),
      end: end.toISOString(),
      durationHours: quote.durationHours,
      available,
      price: priceDto(quote, listing.currency),
    };
  }

  async create(user: User, input: CreateBookingDto): Promise<BookingDto> {
    const listing = await this.findBookable(input.listing);
    if (listing.provider?.userId === user.id) {
      throw new AppException(
        409,
        'OWN_LISTING',
        "You can't book your own listing.",
      );
    }
    const { start, end } = this.parsePeriod(input);
    const fields = await this.categories.bookingFieldsFor(listing.categoryId);
    const { values, errors } = validateBookingDetails(input.details, fields);
    if (errors.length > 0) throw new ValidationProblemException(errors);

    const reference = await this.dataSource.transaction(async (manager) => {
      // Serialize bookings of this listing so two renters can't take the last unit at once.
      await manager
        .getRepository(Listing)
        .createQueryBuilder('listing')
        .setLock('pessimistic_write')
        .where('listing.id = :id', { id: listing.id })
        .getOne();
      if (!(await this.isFree(manager, listing, start, end))) {
        throw new AppException(
          409,
          'LISTING_NOT_AVAILABLE',
          'This rental is already booked for some of those dates. Choose other dates.',
        );
      }
      const quote = await this.priceFor(manager, listing, start, end);
      const booking = await manager.save(
        manager.create(Booking, {
          reference: bookingReference(),
          listingId: listing.id,
          renterId: user.id,
          providerId: listing.providerId,
          status: BookingStatus.REQUESTED,
          startAt: start,
          endAt: end,
          pricingUnit: quote.unit,
          unitCount: quote.unitCount,
          unitPrice: quote.unitPrice.toString(),
          rentalAmount: quote.rental.toString(),
          feesAmount: quote.feesTotal.toString(),
          totalAmount: quote.total.toString(),
          depositAmount: quote.deposit?.toString() ?? null,
          currency: listing.currency,
          fees: quote.fees,
          contactName: input.contact.fullName,
          contactPhone: input.contact.phone,
          contactEmail: input.contact.email,
          details: values,
          specialRequests: input.specialRequests ? input.specialRequests : null,
          paymentMethod: input.paymentMethod,
        }),
      );
      return booking.reference;
    });
    return this.findMine(user, reference);
  }

  async listMine(user: User): Promise<BookingDto[]> {
    const bookings = await this.dataSource.getRepository(Booking).find({
      where: { renterId: user.id },
      order: { createdAt: 'DESC' },
      take: 100,
    });
    return this.toDtos(bookings);
  }

  async findMine(user: User, reference: string): Promise<BookingDto> {
    const booking = await this.dataSource
      .getRepository(Booking)
      .findOneBy({ renterId: user.id, reference: reference.toUpperCase() });
    if (!booking)
      throw new AppException(404, 'BOOKING_NOT_FOUND', 'Booking not found.');
    return (await this.toDtos([booking]))[0];
  }

  /** The booking with what the owner and renter emails need (listing title, owner account). */
  async forEmail(reference: string) {
    const booking = await this.dataSource.getRepository(Booking).findOne({
      where: { reference },
      relations: { provider: true },
    });
    if (!booking) return null;
    const [dto] = await this.toDtos([booking]);
    return { dto, providerUserId: booking.provider?.userId ?? null };
  }

  // --- Helpers ---------------------------------------------------------------------------------

  /** A publicly visible listing (same rule as the catalog); anything else is "not found". */
  private async findBookable(idOrSlug: string): Promise<Listing> {
    const qb = this.dataSource
      .getRepository(Listing)
      .createQueryBuilder('listing');
    applyPublicVisibility(qb);
    qb.andWhere(
      UUID.test(idOrSlug) ? 'listing.id = :key' : 'listing.slug = :key',
      {
        key: idOrSlug.toLowerCase(),
      },
    );
    const listing = await qb.getOne();
    if (!listing)
      throw new AppException(404, 'LISTING_NOT_FOUND', 'Listing not found.');
    return listing;
  }

  private parsePeriod(input: BookingPeriodDto): { start: Date; end: Date } {
    const start = new Date(input.start);
    const end = new Date(input.end);
    const now = Date.now();
    if (start.getTime() < now - PAST_SLACK_MS)
      throw periodError(
        'start',
        'IN_THE_PAST',
        'Choose a start in the future.',
      );
    if (start.getTime() > now + MAX_LEAD_MS)
      throw periodError(
        'start',
        'OUT_OF_RANGE',
        'Bookings open up to a year ahead.',
      );
    if (end.getTime() <= start.getTime())
      throw periodError(
        'end',
        'BEFORE_START',
        'The end must be after the start.',
      );
    return { start, end };
  }

  private async priceFor(
    manager: EntityManager,
    listing: Listing,
    start: Date,
    end: Date,
  ): Promise<Quote> {
    const fees = await manager
      .getRepository(ListingFee)
      .find({ where: { listingId: listing.id }, order: { sortOrder: 'ASC' } });
    const quote = quoteRental(listing, fees, start, end);
    if (isQuoteProblem(quote)) {
      const field: FieldError['field'] =
        quote.code === 'NO_PRICE' ? 'listing' : 'end';
      throw new ValidationProblemException([
        { field, code: quote.code, message: quote.message },
      ]);
    }
    return quote;
  }

  /** At least one unit has no holding booking overlapping [start, end). */
  private async isFree(
    manager: EntityManager,
    listing: Listing,
    start: Date,
    end: Date,
  ): Promise<boolean> {
    const overlapping = await manager
      .getRepository(Booking)
      .createQueryBuilder('booking')
      .where('booking.listingId = :id', { id: listing.id })
      .andWhere('booking.status IN (:...statuses)', {
        statuses: [...HOLDING_STATUSES],
      })
      .andWhere('booking.startAt < :end AND booking.endAt > :start', {
        start,
        end,
      })
      .getCount();
    return overlapping < listing.unitsAvailable;
  }

  private async toDtos(bookings: Booking[]): Promise<BookingDto[]> {
    if (bookings.length === 0) return [];
    const listingIds = [
      ...new Set(bookings.map((booking) => booking.listingId)),
    ];
    const [listings, images, { categories, bookingFields }] = await Promise.all(
      [
        this.dataSource.getRepository(Listing).find({
          where: { id: In(listingIds) },
          relations: { provider: true },
          withDeleted: true,
        }),
        this.dataSource
          .getRepository(ListingImage)
          .find({ where: { listingId: In(listingIds), position: 0 } }),
        this.categories.load(),
      ],
    );
    return bookings.map((booking) => {
      const listing = listings.find((item) => item.id === booking.listingId);
      const category = categories.find(
        (item) => item.id === listing?.categoryId,
      );
      const image = images.find((item) => item.listingId === booking.listingId);
      const fields: CategoryBookingField[] = bookingFields.filter(
        (field) => field.categoryId === listing?.categoryId,
      );
      const currency = booking.currency;
      return {
        reference: booking.reference,
        status: booking.status,
        listing: {
          slug: listing?.slug ?? '',
          title: listing?.title ?? 'Removed listing',
          city: listing?.city ?? '',
          area: listing?.area ?? '',
          categorySlug: category?.slug ?? '',
          categoryName: category?.name ?? '',
          imageUrl: image ? mediaUrl(image.path, this.config) : null,
        },
        providerName: listing?.provider?.displayName ?? '',
        start: booking.startAt.toISOString(),
        end: booking.endAt.toISOString(),
        price: {
          unit: booking.pricingUnit,
          unitCount: booking.unitCount,
          unitPrice: Money.of(booking.unitPrice, currency).toJSON(),
          rental: Money.of(booking.rentalAmount, currency).toJSON(),
          fees: booking.fees.map((fee) => ({
            name: fee.name,
            chargeType: fee.chargeType,
            amount: Money.of(fee.amount, currency).toJSON(),
          })),
          feesTotal: Money.of(booking.feesAmount, currency).toJSON(),
          total: Money.of(booking.totalAmount, currency).toJSON(),
          deposit:
            booking.depositAmount === null
              ? null
              : Money.of(booking.depositAmount, currency).toJSON(),
        },
        contact: {
          fullName: booking.contactName,
          phone: booking.contactPhone,
          email: booking.contactEmail,
        },
        details: fields
          .filter((field) => booking.details[field.key] !== undefined)
          .map((field) => ({
            key: field.key,
            section: field.section,
            label: field.label,
            displayValue: displayBookingAnswer(
              booking.details[field.key],
              field,
            ),
          })),
        specialRequests: booking.specialRequests,
        paymentMethod: booking.paymentMethod,
        createdAt: booking.createdAt.toISOString(),
      };
    });
  }
}
