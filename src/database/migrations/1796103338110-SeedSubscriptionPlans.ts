import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Platform data: the three partner plans of the hybrid commission + subscription model.
 *
 * - Starter: free, 5% commission per completed booking, open now (best for launch).
 * - Professional: monthly subscription + 5% commission. Coming soon, price not announced.
 * - Premium: higher monthly subscription + a negotiated lower commission. Coming soon.
 *
 * Paid plans open once Rentivo has steady bookings: an administrator then sets their price and
 * switches them to AVAILABLE. Exists in every environment. IDs are fixed so other data can rely
 * on them.
 */

interface PlanSeed {
  id: string;
  code: string;
  name: string;
  tagline: string;
  price: string | null;
  commissionRate: string | null;
  includes: string | null;
  status: 'AVAILABLE' | 'COMING_SOON';
  recommended: boolean;
  features: { key: string; label: string }[];
}

const id = (n: number) =>
  `a3000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const PLAN_SEED: PlanSeed[] = [
  {
    id: id(1),
    code: 'starter',
    name: 'Starter Partner',
    tagline: 'Best for launch',
    price: '0.00',
    commissionRate: '5.0000',
    includes: null,
    status: 'AVAILABLE',
    recommended: true,
    features: [
      { key: 'listings', label: 'Create rental listings' },
      { key: 'booking_requests', label: 'Receive booking requests' },
      { key: 'partner_dashboard', label: 'Basic partner dashboard' },
    ],
  },
  {
    id: id(2),
    code: 'professional',
    name: 'Professional Partner',
    tagline: 'For growing rental businesses',
    price: null,
    commissionRate: '5.0000',
    includes: 'starter',
    status: 'COMING_SOON',
    recommended: false,
    features: [
      {
        key: 'advanced_booking_management',
        label: 'Advanced booking management',
      },
      {
        key: 'calendar_availability',
        label: 'Calendar and availability management',
      },
      { key: 'revenue_reports', label: 'Sales and revenue reports' },
      { key: 'priority_placement', label: 'Priority listing placement' },
    ],
  },
  {
    id: id(3),
    code: 'premium',
    name: 'Premium Partner',
    tagline: 'For established businesses and fleets',
    price: null,
    commissionRate: null,
    includes: 'professional',
    status: 'COMING_SOON',
    recommended: false,
    features: [
      { key: 'staff_accounts', label: 'Multiple staff accounts' },
      { key: 'advanced_analytics', label: 'Advanced analytics' },
      { key: 'promotional_campaigns', label: 'Promotional campaigns' },
      { key: 'priority_support', label: 'Priority support' },
    ],
  },
];

export class SeedSubscriptionPlans1796103338110 implements MigrationInterface {
  name = 'SeedSubscriptionPlans1796103338110';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // In order, so each plan's "includes" already exists (foreign key).
    for (const [index, plan] of PLAN_SEED.entries()) {
      await queryRunner.query(
        `INSERT INTO "subscription_plans" ("id", "code", "name", "tagline", "sort_order", "price_amount", "currency", "billing_period", "commission_rate", "includes_plan_code", "features", "status", "is_recommended")
         VALUES ($1, $2, $3, $4, $5, $6, 'PHP', 'MONTH', $7, $8, $9::jsonb, $10, $11)`,
        [
          plan.id,
          plan.code,
          plan.name,
          plan.tagline,
          index + 1,
          plan.price,
          plan.commissionRate,
          plan.includes,
          JSON.stringify(plan.features),
          plan.status,
          plan.recommended,
        ],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "subscription_plans" WHERE "id" = ANY($1)`,
      [PLAN_SEED.map((plan) => plan.id)],
    );
  }
}
