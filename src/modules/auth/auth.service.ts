import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, QueryFailedError, type Repository } from 'typeorm';
import { AppException } from '../../common/errors/app.exception.js';
import type { FieldError } from '../../common/errors/problem-details.js';
import { ValidationProblemException } from '../../common/errors/validation-problem.exception.js';
import type { SubscriptionPlan } from '../subscriptions/entities/subscription-plan.entity.js';
import { SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { PartnerAgreementNotifier } from '../subscriptions/partner-agreement.mail.js';
import { AppConfig } from '../../config/app-config.js';
import { durationToMs, signAccessToken } from './crypto/access-token.js';
import { PasswordHasher } from './crypto/password-hasher.js';
import type {
  AuthSessionDto,
  AuthUserDto,
  LoginDto,
  RegisterDto,
} from './dto/auth.dto.js';
import {
  AffiliateApplication,
  AffiliateApplicationStatus,
} from './entities/affiliate-application.entity.js';
import { PlatformRole, UserRole } from './entities/user-role.entity.js';
import { User, UserStatus } from './entities/user.entity.js';
import {
  RefreshTokensService,
  invalidRefreshToken,
} from './refresh-tokens.service.js';

const UNIQUE_VIOLATION = '23505';

const isUniqueViolation = (error: unknown) =>
  error instanceof QueryFailedError &&
  (error.driverError as { code?: string } | undefined)?.code ===
    UNIQUE_VIOLATION;

const invalidCredentials = () =>
  new AppException(
    401,
    'INVALID_CREDENTIALS',
    'The email or password is incorrect.',
  );

/** Registration, sign-in, token refresh and sign-out (feature: authentication). */
@Injectable()
export class AuthService {
  private readonly accessTtlMs: number;

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(AffiliateApplication)
    private readonly applications: Repository<AffiliateApplication>,
    private readonly refreshTokens: RefreshTokensService,
    private readonly passwordHasher: PasswordHasher,
    private readonly config: AppConfig,
    private readonly subscriptions: SubscriptionsService,
    private readonly agreementMail: PartnerAgreementNotifier,
  ) {
    this.accessTtlMs = durationToMs(config.jwt.expiresIn);
  }

  /**
   * Creates the account with its roles (CUSTOMER always, PROVIDER when chosen) and signs the new
   * user in. Affiliate applications are separate (POST /affiliates/applications).
   */
  async register(
    input: RegisterDto,
    userAgent: string | null,
  ): Promise<AuthSessionDto> {
    const roles = new Set<PlatformRole>([
      PlatformRole.CUSTOMER,
      ...(input.roles ?? []),
    ]);
    const plan = await this.ownerPlan(input, roles.has(PlatformRole.PROVIDER));
    const passwordHash = await this.passwordHasher.hash(input.password);

    let userId: string;
    try {
      userId = await this.dataSource.transaction(async (manager) => {
        const user = await manager.save(
          manager.create(User, {
            email: input.email,
            passwordHash,
            fullName: input.fullName,
            roles: [...roles].map((role) => manager.create(UserRole, { role })),
          }),
        );
        if (plan) {
          await this.subscriptions.startForNewOwner(
            manager,
            user.id,
            plan,
            new Date(),
          );
        }
        return user.id;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppException(
          409,
          'EMAIL_ALREADY_REGISTERED',
          'An account with this email already exists. Log in instead.',
        );
      }
      throw error;
    }

    // The owner gets their partner-agreement email and the team inbox a contract request.
    if (plan) {
      this.agreementMail.newOwner(
        { fullName: input.fullName, email: input.email },
        plan,
      );
    }

    return this.startSession(await this.loadUser(userId), userAgent);
  }

  /**
   * An owner who chooses a plan at sign-up must accept the commission and partner-agreement
   * terms; owners may also sign up without a plan. The plan fields are refused for renters.
   */
  private async ownerPlan(
    input: RegisterDto,
    isOwner: boolean,
  ): Promise<SubscriptionPlan | null> {
    if (!isOwner) {
      const errors: FieldError[] = [];
      if (input.planCode !== undefined) {
        errors.push({
          field: 'planCode',
          code: 'OWNERS_ONLY',
          message: 'Only owner sign-ups choose a partner plan.',
        });
      }
      if (input.acceptPartnerTerms !== undefined) {
        errors.push({
          field: 'acceptPartnerTerms',
          code: 'OWNERS_ONLY',
          message: 'Only owner sign-ups accept partner terms.',
        });
      }
      if (errors.length > 0) throw new ValidationProblemException(errors);
      return null;
    }
    // Owners usually sign up with the plain form and join a partner plan later, from the owner
    // dashboard (POST /partner-subscriptions/me). Choosing a plan here is still possible.
    if (input.planCode === undefined && input.acceptPartnerTerms === undefined)
      return null;
    if (input.acceptPartnerTerms !== true) {
      throw new ValidationProblemException([
        {
          field: 'acceptPartnerTerms',
          code: 'REQUIRED',
          message:
            'Accept the commission and partner agreement terms to become an owner.',
        },
      ]);
    }
    return this.subscriptions.resolveSignupPlan(input.planCode);
  }

  /** Same answer for an unknown email and a wrong password, after the same amount of work. */
  async login(
    input: LoginDto,
    userAgent: string | null,
    options: { requireRole?: PlatformRole } = {},
  ): Promise<AuthSessionDto> {
    const found = await this.users
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .leftJoinAndSelect('user.roles', 'role')
      .where('user.email = :email', { email: input.email })
      .getOne();

    const valid = await this.passwordHasher.verify(
      input.password,
      found?.passwordHash,
    );
    if (!valid || !found) throw invalidCredentials();
    // A required role (admin sign-in) that the account lacks gets the same answer as a wrong
    // password, so the admin login reveals nothing about ordinary accounts.
    if (
      options.requireRole &&
      !found.roles.some((role) => role.role === options.requireRole)
    ) {
      throw invalidCredentials();
    }
    if (found.status !== UserStatus.ACTIVE) {
      throw new AppException(
        403,
        'ACCOUNT_SUSPENDED',
        'This account is suspended. Contact Rentivo support.',
      );
    }
    if (this.passwordHasher.needsRehash(found.passwordHash)) {
      await this.users.update(found.id, {
        passwordHash: await this.passwordHasher.hash(input.password),
      });
    }
    return this.startSession(await this.loadUser(found.id), userAgent);
  }

  /** Exchanges a refresh token for a new pair in the same session. */
  async refresh(
    refreshToken: string,
    userAgent: string | null,
  ): Promise<AuthSessionDto> {
    const { userId, familyId } = await this.refreshTokens.consume(refreshToken);
    const user = await this.findActiveUser(userId);
    if (!user) {
      await this.refreshTokens.revokeFamily(familyId);
      throw invalidRefreshToken();
    }
    return this.startSession(user, userAgent, familyId);
  }

  logout(refreshToken: string): Promise<void> {
    return this.refreshTokens.revoke(refreshToken);
  }

  /** The current, active user with roles, or null (deleted or suspended). Used on every request. */
  async findActiveUser(id: string): Promise<User | null> {
    const user = await this.users.findOne({
      where: { id },
      relations: { roles: true },
    });
    return user?.status === UserStatus.ACTIVE ? user : null;
  }

  async toAuthUser(user: User): Promise<AuthUserDto> {
    const application = await this.applications.findOne({
      where: { userId: user.id },
      select: { status: true, id: true },
    });
    const order = Object.values(PlatformRole);
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      roles: user.roles
        .map((role) => role.role)
        .sort((a, b) => order.indexOf(a) - order.indexOf(b)),
      affiliateStatus:
        (application?.status as AffiliateApplicationStatus | undefined) ?? null,
    };
  }

  private async loadUser(id: string): Promise<User> {
    return this.users.findOneOrFail({
      where: { id },
      relations: { roles: true },
    });
  }

  private async startSession(
    user: User,
    userAgent: string | null,
    familyId?: string,
  ): Promise<AuthSessionDto> {
    const refresh = await this.refreshTokens.issue(
      user.id,
      userAgent,
      familyId,
    );
    return {
      accessToken: signAccessToken(
        user.id,
        this.config.jwt.secret,
        this.accessTtlMs,
      ),
      tokenType: 'Bearer',
      expiresIn: Math.floor(this.accessTtlMs / 1000),
      refreshToken: refresh.token,
      refreshExpiresIn: this.refreshTokens.ttlSeconds,
      user: await this.toAuthUser(user),
    };
  }
}
