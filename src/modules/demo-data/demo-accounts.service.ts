import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { PasswordHasher } from '../auth/crypto/password-hasher.js';
import { PlatformRole, UserRole } from '../auth/entities/user-role.entity.js';
import { User, UserStatus } from '../auth/entities/user.entity.js';
import {
  PartnerSubscription,
  PartnerSubscriptionStatus,
} from '../subscriptions/entities/partner-subscription.entity.js';
import {
  PlanStatus,
  SubscriptionPlan,
} from '../subscriptions/entities/subscription-plan.entity.js';

/**
 * Shared password of the demo accounts. Development only: the CLI refuses to run in production
 * unless forced, and the `.test` domain can never receive mail.
 */
export const DEMO_PASSWORD = 'Rentivo123!';

export const DEMO_ACCOUNTS = [
  {
    email: 'renter@rentivo.test',
    fullName: 'Rina Renter',
    roles: [PlatformRole.CUSTOMER],
  },
  {
    email: 'owner@rentivo.test',
    fullName: 'Oscar Owner',
    roles: [PlatformRole.CUSTOMER, PlatformRole.PROVIDER],
  },
  {
    email: 'admin@rentivo.test',
    fullName: 'Ada Admin',
    roles: [PlatformRole.CUSTOMER, PlatformRole.ADMIN],
  },
] as const;

/**
 * Creates (or resets) the demo login accounts: a renter, an owner and an admin, all with
 * DEMO_PASSWORD. Idempotent: existing accounts get their password, name, status and roles reset.
 */
@Injectable()
export class DemoAccountsService {
  private readonly hasher = new PasswordHasher();

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async seed(): Promise<{ email: string; roles: PlatformRole[] }[]> {
    const passwordHash = await this.hasher.hash(DEMO_PASSWORD);
    await this.dataSource.transaction(async (manager) => {
      for (const account of DEMO_ACCOUNTS) {
        const existing = await manager.findOne(User, {
          where: { email: account.email },
        });
        const userId =
          existing?.id ??
          (
            await manager.save(
              manager.create(User, {
                email: account.email,
                fullName: account.fullName,
                passwordHash,
              }),
            )
          ).id;
        await manager.update(User, userId, {
          fullName: account.fullName,
          passwordHash,
          status: UserStatus.ACTIVE,
        });
        await manager.delete(UserRole, { userId });
        await manager.insert(
          UserRole,
          account.roles.map((role) => ({ userId, role })),
        );
        // Owners are on a partner plan (as after a real owner sign-up): the recommended open plan.
        await manager.delete(PartnerSubscription, { userId });
        if (
          (account.roles as readonly PlatformRole[]).includes(
            PlatformRole.PROVIDER,
          )
        ) {
          const plan =
            (await manager.findOne(SubscriptionPlan, {
              where: { status: PlanStatus.AVAILABLE, isRecommended: true },
              order: { sortOrder: 'ASC' },
            })) ??
            (await manager.findOne(SubscriptionPlan, {
              where: { status: PlanStatus.AVAILABLE },
              order: { sortOrder: 'ASC' },
            }));
          if (plan) {
            await manager.insert(PartnerSubscription, {
              userId,
              planId: plan.id,
              status: PartnerSubscriptionStatus.PENDING_AGREEMENT,
              termsAcknowledgedAt: new Date(),
            });
          }
        }
      }
    });
    return DEMO_ACCOUNTS.map(({ email, roles }) => ({
      email,
      roles: [...roles],
    }));
  }
}
