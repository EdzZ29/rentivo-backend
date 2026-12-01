import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsISO8601,
  IsObject,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { MoneyDto } from '../../listings/dto/listing.dto.js';
import {
  BookingStatus,
  PaymentMethod,
  type PricingUnit,
} from '../entities/booking.entity.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const ISO_WITH_OFFSET = { strict: true, strictSeparator: true };

/** Listing id or slug, and the period. Times carry their offset, e.g. 2026-12-03T10:00:00+08:00. */
export class BookingPeriodDto {
  @ApiProperty({
    description: 'Listing id or slug.',
    example: 'toyota-vios-1-3-xle-2022-8sw7zl',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(140)
  listing: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-03T10:00:00+08:00' })
  @IsISO8601(ISO_WITH_OFFSET)
  start: string;

  @ApiProperty({ format: 'date-time', example: '2026-12-06T10:00:00+08:00' })
  @IsISO8601(ISO_WITH_OFFSET)
  end: string;
}

export class BookingContactDto {
  @ApiProperty({ minLength: 2, maxLength: 100, example: 'Juan dela Cruz' })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  fullName: string;

  @ApiProperty({
    example: '+63 917 123 4567',
    description: 'Mobile number with country code.',
  })
  @Transform(trim)
  @IsString()
  @Matches(/^\+?[0-9][0-9 ()-]{6,24}$/, {
    message: 'phone must be a phone number such as +63 917 123 4567',
  })
  phone: string;

  @ApiProperty({
    example: 'juan@example.com',
    description: 'Where the booking voucher is sent.',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email: string;
}

export class CreateBookingDto extends BookingPeriodDto {
  @ApiProperty({ type: BookingContactDto })
  @IsObject()
  @ValidateNested()
  @Type(() => BookingContactDto)
  contact: BookingContactDto;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description:
      "Answers to the category's booking fields (Category.bookingFields), by key: string, whole number or boolean.",
    example: {
      driverGivenNames: 'Juan',
      driverSurname: 'dela Cruz',
      driverAge: 30,
      licenseCountry: 'PH',
    },
  })
  @IsObject()
  details: Record<string, unknown>;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @Transform(trim)
  @ValidateIf((_, value: unknown) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(500)
  specialRequests?: string | null;

  @ApiProperty({
    enum: PaymentMethod,
    enumName: 'PaymentMethod',
    description: 'PAY_AT_PICKUP: paid to the owner at pick-up or check-in.',
  })
  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;
}

export class BookingFeeDto {
  @ApiProperty() name: string;
  @ApiProperty({ enum: ['ONE_TIME', 'PER_UNIT'] }) chargeType:
    'ONE_TIME' | 'PER_UNIT';
  @ApiProperty({ type: MoneyDto }) amount: MoneyDto;
}

export class BookingPriceDto {
  @ApiProperty({
    enum: ['hour', 'day', 'week', 'month'],
    description: 'The price unit charged.',
  })
  unit: PricingUnit;
  @ApiProperty({ description: 'Units charged (rounded up).' })
  unitCount: number;
  @ApiProperty({ type: MoneyDto }) unitPrice: MoneyDto;
  @ApiProperty({ type: MoneyDto, description: 'unitPrice × unitCount.' })
  rental: MoneyDto;
  @ApiProperty({ type: [BookingFeeDto] }) fees: BookingFeeDto[];
  @ApiProperty({ type: MoneyDto }) feesTotal: MoneyDto;
  @ApiProperty({ type: MoneyDto, description: 'rental + feesTotal.' })
  total: MoneyDto;
  @ApiProperty({
    type: MoneyDto,
    nullable: true,
    description: 'Refundable security deposit, paid separately (not in total).',
  })
  deposit: MoneyDto | null;
}

/** The price for a period, and whether a unit is free then. */
export class BookingQuoteDto {
  @ApiProperty({ format: 'date-time' }) start: string;
  @ApiProperty({ format: 'date-time' }) end: string;
  @ApiProperty({ description: 'Rounded up to whole hours.' })
  durationHours: number;
  @ApiProperty({ description: 'A unit is free for the whole period.' })
  available: boolean;
  @ApiProperty({ type: BookingPriceDto }) price: BookingPriceDto;
}

export class BookingListingDto {
  @ApiProperty() slug: string;
  @ApiProperty() title: string;
  @ApiProperty() city: string;
  @ApiProperty() area: string;
  @ApiProperty() categorySlug: string;
  @ApiProperty() categoryName: string;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Absolute URL of the cover image.',
  })
  imageUrl: string | null;
}

export class BookingDetailLineDto {
  @ApiProperty() key: string;
  @ApiProperty() section: string;
  @ApiProperty() label: string;
  @ApiProperty({ example: 'Philippines' }) displayValue: string;
}

export class BookingDto {
  @ApiProperty({ example: 'RV-7K2M9QXA' }) reference: string;
  @ApiProperty({ enum: BookingStatus, enumName: 'BookingStatus' })
  status: BookingStatus;
  @ApiProperty({ type: BookingListingDto }) listing: BookingListingDto;
  @ApiProperty({ description: 'Owner display name.' }) providerName: string;
  @ApiProperty({ format: 'date-time' }) start: string;
  @ApiProperty({ format: 'date-time' }) end: string;
  @ApiProperty({ type: BookingPriceDto }) price: BookingPriceDto;
  @ApiProperty({ type: BookingContactDto }) contact: BookingContactDto;
  @ApiProperty({ type: [BookingDetailLineDto] })
  details: BookingDetailLineDto[];
  @ApiProperty({ type: String, nullable: true }) specialRequests: string | null;
  @ApiProperty({ enum: PaymentMethod, enumName: 'PaymentMethod' })
  paymentMethod: PaymentMethod;
  @ApiProperty({ format: 'date-time' }) createdAt: string;
}

export class BookingListDto {
  @ApiProperty({ type: [BookingDto] }) data: BookingDto[];
}
