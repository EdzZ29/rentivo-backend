import { Injectable, Logger } from '@nestjs/common';
import { html, type Mailable, type MailContent, Mailer } from '@nestjs/mail';
import { AppConfig } from '../../config/app-config.js';
import type { SubscriptionPlan } from './entities/subscription-plan.entity.js';

export interface NewOwner {
  fullName: string;
  email: string;
}

export interface AgreementMailData {
  owner: NewOwner;
  plan: Pick<SubscriptionPlan, 'name' | 'priceAmount' | 'currency'>;
  dashboardUrl: string;
}

/** "Free", "₱999.00 / month" or "Monthly fee set in your agreement". Never the commission rate. */
export function planPriceLabel(plan: AgreementMailData['plan']): string {
  if (plan.priceAmount === null) return 'Monthly fee set in your agreement';
  if (Number(plan.priceAmount) === 0) return 'Free';
  const symbol = plan.currency === 'PHP' ? '₱' : `${plan.currency} `;
  return `${symbol}${Number(plan.priceAmount).toLocaleString('en-PH', { minimumFractionDigits: 2 })} / month`;
}

const isFree = (plan: AgreementMailData['plan']) =>
  plan.priceAmount !== null && Number(plan.priceAmount) === 0;

const FONT =
  'font-family:Arial,Helvetica,sans-serif;color:#0f172a;line-height:1.55';

/**
 * To the new owner: what they signed up for, and that the partner agreement (contract) with
 * their commission rate comes next. The rate itself is only in the agreement.
 */
export class OwnerAgreementMail implements Mailable<AgreementMailData> {
  render({ owner, plan, dashboardUrl }: AgreementMailData): MailContent {
    const firstName = owner.fullName.split(/\s+/)[0] || owner.fullName;
    const terms = isFree(plan)
      ? 'your commission rate'
      : 'your commission rate and monthly fee';
    return {
      subject: `Your Rentivo partner agreement – ${plan.name} plan`,
      html: html`<div style="${FONT}">
        <p>Hi ${firstName},</p>
        <p>Welcome to Rentivo as an owner. Here is what happens next.</p>
        <p>
          <strong>Your plan:</strong> ${plan.name} · ${planPriceLabel(plan)}<br />
          <strong>Commission:</strong> charged on every completed booking.
          Listing your rentals has no commission.
        </p>
        <p>
          Our team will send your
          <strong>partner agreement (contract)</strong> to this email address.
          It sets out ${terms}. Your plan starts once it is signed.
        </p>
        <p>
          While you wait, you can set up your owner profile and prepare your
          listings:
          <a href="${dashboardUrl}">open your owner dashboard</a>.
        </p>
        <p>Questions about the agreement? Just reply to this email.</p>
        <p>— The Rentivo team</p>
      </div>`,
    };
  }
}

/** To the Rentivo team inbox: a new owner is waiting for their partner agreement. */
export class TeamAgreementRequestMail implements Mailable<AgreementMailData> {
  render({ owner, plan }: AgreementMailData): MailContent {
    const terms = isFree(plan)
      ? 'commission rate'
      : 'commission rate and monthly fee';
    return {
      subject: `Partner agreement needed: ${owner.fullName} (${plan.name})`,
      html: html`<div style="${FONT}">
        <p>
          A new owner signed up and accepted the commission and partner
          agreement terms.
        </p>
        <p>
          <strong>Name:</strong> ${owner.fullName}<br />
          <strong>Email:</strong> ${owner.email}<br />
          <strong>Plan:</strong> ${plan.name} · ${planPriceLabel(plan)}
        </p>
        <p>
          Prepare their partner agreement (contract) with the agreed ${terms},
          and send it to ${owner.email}. Replying to this email writes to the
          owner.
        </p>
      </div>`,
    };
  }
}

/**
 * Sends the partner-agreement emails when an owner signs up. Runs after the account is saved and
 * never fails the sign-up: problems are logged (the team can still see the owner in the database).
 */
@Injectable()
export class PartnerAgreementNotifier {
  private readonly logger = new Logger(PartnerAgreementNotifier.name);

  constructor(
    private readonly mailer: Mailer,
    private readonly config: AppConfig,
  ) {}

  /** Starts sending in the background; returns at once. */
  newOwner(owner: NewOwner, plan: SubscriptionPlan): void {
    void this.send(owner, plan).catch((error: unknown) => {
      this.logger.error(
        `Partner agreement email failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    });
  }

  async send(owner: NewOwner, plan: SubscriptionPlan): Promise<void> {
    const data: AgreementMailData = {
      owner,
      plan,
      dashboardUrl: `${this.config.mail.frontendUrl}/owner/dashboard`,
    };
    const team = this.config.mail.teamAddress;
    await this.mailer.send(OwnerAgreementMail, {
      to: { name: owner.fullName, address: owner.email },
      ...(team ? { replyTo: team } : {}),
      data,
    });
    if (team) {
      await this.mailer.send(TeamAgreementRequestMail, {
        to: team,
        replyTo: { name: owner.fullName, address: owner.email },
        data,
      });
    }
  }
}
