import { InMemoryMailTransport, MailModule, type Mailer } from '@nestjs/mail';
import { Test } from '@nestjs/testing';
import { AppConfig } from '../../config/app-config.js';
import type { SubscriptionPlan } from './entities/subscription-plan.entity.js';
import {
  type AgreementMailData,
  OwnerAgreementMail,
  PartnerAgreementNotifier,
  TeamAgreementRequestMail,
  planPriceLabel,
} from './partner-agreement.mail.js';

const free = { name: 'Starter', priceAmount: '0.00', currency: 'PHP' };
const paid = { name: 'Professional', priceAmount: '999.00', currency: 'PHP' };
const negotiated = { name: 'Premium', priceAmount: null, currency: 'PHP' };
const owner = { fullName: 'Juan <b>dela</b> Cruz', email: 'juan@example.com' };
const data = (plan: AgreementMailData['plan']): AgreementMailData => ({
  owner,
  plan,
  dashboardUrl: 'http://localhost:3001/owner/dashboard',
});
const body = (content: { html?: unknown }) => String(content.html);

describe('planPriceLabel', () => {
  it('labels free, priced and agreement-set plans', () => {
    expect(planPriceLabel(free)).toBe('Free');
    expect(planPriceLabel(paid)).toBe('₱999.00 / month');
    expect(planPriceLabel(negotiated)).toBe(
      'Monthly fee set in your agreement',
    );
  });
});

describe('OwnerAgreementMail', () => {
  it('tells the owner the agreement (contract) is coming, without a rate', () => {
    const mail = new OwnerAgreementMail().render(data(paid));
    expect(mail.subject).toBe(
      'Your Rentivo partner agreement – Professional plan',
    );
    const html = body(mail);
    expect(html).toContain('partner agreement (contract)');
    expect(html).toContain('commission rate and monthly fee');
    expect(html).toContain('http://localhost:3001/owner/dashboard');
    expect(html).not.toMatch(/\d\s*%/);
  });

  it('leaves out the monthly fee for a free plan', () => {
    const html = body(new OwnerAgreementMail().render(data(free)));
    expect(html).toContain('your commission rate.');
    expect(html).not.toContain('monthly fee');
  });

  it('escapes names', () => {
    const html = body(new OwnerAgreementMail().render(data(paid)));
    expect(html).not.toContain('<b>');
  });
});

describe('TeamAgreementRequestMail', () => {
  it('asks the team to prepare the contract for the owner', () => {
    const mail = new TeamAgreementRequestMail().render(data(negotiated));
    expect(mail.subject).toBe(
      'Partner agreement needed: Juan <b>dela</b> Cruz (Premium)',
    );
    expect(body(mail)).toContain('juan@example.com');
    expect(body(mail)).not.toContain('<b>dela');
  });
});

describe('PartnerAgreementNotifier', () => {
  const config = (teamAddress: string | null) =>
    ({
      mail: { teamAddress, frontendUrl: 'http://localhost:3001' },
    }) as unknown as AppConfig;
  const plan = { ...paid } as SubscriptionPlan;

  it('emails the owner and the team inbox, each replying to the other', async () => {
    const send = vi.fn().mockResolvedValue({});
    await new PartnerAgreementNotifier(
      { send } as unknown as Mailer,
      config('team@example.com'),
    ).send(owner, plan);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0][0]).toBe(OwnerAgreementMail);
    expect(send.mock.calls[0][1]).toMatchObject({
      to: { address: 'juan@example.com' },
      replyTo: 'team@example.com',
    });
    expect(send.mock.calls[1][0]).toBe(TeamAgreementRequestMail);
    expect(send.mock.calls[1][1]).toMatchObject({
      to: 'team@example.com',
      replyTo: { address: 'juan@example.com' },
    });
  });

  it('only emails the owner when no team inbox is configured', async () => {
    const send = vi.fn().mockResolvedValue({});
    await new PartnerAgreementNotifier(
      { send } as unknown as Mailer,
      config(null),
    ).send(owner, plan);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('never throws from newOwner when sending fails', async () => {
    const send = vi.fn().mockRejectedValue(new Error('SMTP down'));
    const notifier = new PartnerAgreementNotifier(
      { send } as unknown as Mailer,
      config(null),
    );
    expect(() => notifier.newOwner(owner, plan)).not.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});

describe('PartnerAgreementNotifier with the real Mailer', () => {
  it('delivers both emails from the configured sender', async () => {
    const transport = new InMemoryMailTransport();
    const config = {
      mail: {
        teamAddress: 'team@example.com',
        frontendUrl: 'http://localhost:3001',
      },
    } as unknown as AppConfig;
    const moduleRef = await Test.createTestingModule({
      imports: [
        MailModule.forRoot({
          transport,
          from: { name: 'Rentivo', address: 'rentivo@example.com' },
        }),
      ],
      providers: [
        PartnerAgreementNotifier,
        { provide: AppConfig, useValue: config },
      ],
    }).compile();

    await moduleRef
      .get(PartnerAgreementNotifier)
      .send(owner, { ...paid } as SubscriptionPlan);

    const toOwner = transport.assertSent({ to: 'juan@example.com' });
    expect(toOwner.from.address).toBe('rentivo@example.com');
    expect(toOwner.subject).toContain('Professional plan');
    expect(toOwner.text).toContain('partner agreement (contract)');
    transport.assertSent({ to: 'team@example.com' });
    await moduleRef.close();
  });
});
