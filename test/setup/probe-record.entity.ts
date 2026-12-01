import { Column, Entity } from 'typeorm';
import { MoneyColumn } from '../../src/common/money/money-column.js';
import { SoftDeletableEntity } from '../../src/database/base.entity.js';

/** Test-only entity exercising the standard fields and the money column. */
@Entity({ name: 'probe_records', schema: 'e2e_probe' })
export class ProbeRecord extends SoftDeletableEntity {
  @Column({ type: 'varchar', length: 80 })
  displayName: string;

  @MoneyColumn()
  priceAmount: string;

  @Column({ type: 'char', length: 3, default: 'PHP' })
  priceCurrency: string;
}

/** Hand-written DDL (the app never synchronizes); mirrors what a migration would create. */
export const PROBE_RECORD_DDL = `
  CREATE SCHEMA IF NOT EXISTS e2e_probe;
  DROP TABLE IF EXISTS e2e_probe.probe_records;
  CREATE TABLE e2e_probe.probe_records (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz NULL,
    display_name varchar(80) NOT NULL,
    price_amount numeric(14,2) NOT NULL,
    price_currency char(3) NOT NULL DEFAULT 'PHP'
  );
`;
