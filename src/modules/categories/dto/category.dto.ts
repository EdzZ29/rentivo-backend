import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, Max, Min, ValidateIf } from 'class-validator';
import { AttributeType } from '../entities/category-attribute.entity.js';
import { BookingFieldType } from '../entities/category-booking-field.entity.js';

export class AttributeOptionDto {
  @ApiProperty() value: string;
  @ApiProperty() label: string;
}

export class CategoryAttributeDto {
  @ApiProperty({ example: 'transmission' }) key: string;
  @ApiProperty() label: string;
  @ApiProperty({ enum: AttributeType }) type: AttributeType;
  @ApiProperty({ type: [AttributeOptionDto] }) options: AttributeOptionDto[];
  @ApiProperty({ type: String, nullable: true }) unit: string | null;
  @ApiProperty() filterable: boolean;
  @ApiProperty() showOnCard: boolean;
}

export class BookingFieldConditionDto {
  @ApiProperty() key: string;
  @ApiProperty({ oneOf: [{ type: 'string' }, { type: 'boolean' }] })
  value: string | boolean;
}

/** A question the renter answers when booking in this category. */
export class BookingFieldDto {
  @ApiProperty({ example: 'driverAge' }) key: string;
  @ApiProperty({ example: 'Driver details', description: 'Form section.' })
  section: string;
  @ApiProperty({ example: 'Driver age' }) label: string;
  @ApiProperty({ enum: BookingFieldType, enumName: 'BookingFieldType' })
  type: BookingFieldType;
  @ApiProperty() required: boolean;
  @ApiProperty({
    type: BookingFieldConditionDto,
    nullable: true,
    description: 'Required only when another field has this value.',
  })
  requiredWhen: BookingFieldConditionDto | null;
  @ApiProperty({ type: [AttributeOptionDto] }) options: AttributeOptionDto[];
  @ApiProperty({ type: Number, nullable: true, description: 'NUMBER minimum.' })
  min: number | null;
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'NUMBER maximum, or TEXT length limit.',
  })
  max: number | null;
  @ApiProperty({ type: String, nullable: true }) placeholder: string | null;
  @ApiProperty({ type: String, nullable: true }) help: string | null;
}

export class SubcategoryDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() slug: string;
  @ApiProperty() name: string;
  @ApiProperty() iconKey: string;
  @ApiProperty() listingCount: number;
  @ApiProperty({
    type: [CategoryAttributeDto],
    description: 'Attributes added by the subcategory.',
  })
  attributes: CategoryAttributeDto[];
}

export class CategoryDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ example: 'cars-and-vehicles' }) slug: string;
  @ApiProperty() name: string;
  @ApiProperty({ example: 'car' }) iconKey: string;
  @ApiProperty({ type: String, nullable: true }) description: string | null;
  @ApiProperty({ description: 'Publicly visible listings in this category.' })
  listingCount: number;
  @ApiProperty({ type: [SubcategoryDto] }) subcategories: SubcategoryDto[];
  @ApiProperty({ type: [CategoryAttributeDto] })
  attributes: CategoryAttributeDto[];
  @ApiProperty({
    type: [BookingFieldDto],
    description: 'What a renter answers when booking in this category.',
  })
  bookingFields: BookingFieldDto[];
}

export class CategoryListDto {
  @ApiProperty({ type: [CategoryDto] }) data: CategoryDto[];
}

export class ListCategoriesQueryDto {
  @ApiPropertyOptional({ enum: ['order', 'popular'], default: 'order' })
  @IsIn(['order', 'popular'])
  sort: 'order' | 'popular' = 'order';

  @ApiPropertyOptional({ minimum: 1, maximum: 50 })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
