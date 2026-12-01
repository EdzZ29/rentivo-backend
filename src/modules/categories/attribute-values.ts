import type { AttributeValue } from '../listings/entities/listing.entity.js';
import {
  AttributeType,
  type CategoryAttribute,
} from './entities/category-attribute.entity.js';

export type AttributeDefinition = Pick<
  CategoryAttribute,
  'key' | 'label' | 'type' | 'options' | 'unit'
>;

/**
 * Checks a listing's attribute values against its category's definitions (FR-005): only known
 * keys, the right type, and options from the list. Returns problems as `key: reason` (empty when
 * valid). Used by the demo seed now and by the provider listing editor later.
 */
export function validateAttributeValues(
  values: Record<string, AttributeValue>,
  definitions: readonly AttributeDefinition[],
): string[] {
  const byKey = new Map(
    definitions.map((definition) => [definition.key, definition]),
  );
  const problems: string[] = [];
  for (const [key, value] of Object.entries(values)) {
    const definition = byKey.get(key);
    if (!definition) {
      problems.push(`${key}: not an attribute of this category`);
      continue;
    }
    const allowed = new Set(
      (definition.options ?? []).map((option) => option.value),
    );
    switch (definition.type) {
      case AttributeType.SINGLE_SELECT:
        if (typeof value !== 'string' || !allowed.has(value))
          problems.push(`${key}: must be one of ${[...allowed].join(', ')}`);
        break;
      case AttributeType.MULTI_SELECT:
        if (
          !Array.isArray(value) ||
          value.length === 0 ||
          value.some((item) => !allowed.has(item))
        ) {
          problems.push(
            `${key}: must be a non-empty list of ${[...allowed].join(', ')}`,
          );
        }
        break;
      case AttributeType.NUMBER:
        if (typeof value !== 'number' || !Number.isFinite(value) || value < 0)
          problems.push(`${key}: must be a non-negative number`);
        break;
      case AttributeType.BOOLEAN:
        if (typeof value !== 'boolean')
          problems.push(`${key}: must be true or false`);
        break;
      case AttributeType.TEXT:
        if (
          typeof value !== 'string' ||
          value.trim() === '' ||
          value.length > 120
        )
          problems.push(`${key}: must be text of 1–120 characters`);
        break;
    }
  }
  return problems;
}
