import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { html, type Mailable, type MailContent, Mailer } from '@nestjs/mail';
import type { DataSource } from 'typeorm';
import { AppConfig } from '../../config/app-config.js';
import { User } from '../auth/entities/user.entity.js';
import type { BookingDto } from './dto/booking.dto.js';
import { BookingsService } from './bookings.service.js';

const FONT =
  'font-family:Arial,Helvetica,sans-serif;color:#0f172a;line-height:1.55';

const peso = ({ amount }: { amount: string }) =>
  `₱${Number(amount).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`;

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-PH', {
    timeZone: 'Asia/Manila',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

export interface BookingMailData {
  booking: BookingDto;
  link: string;
}

function summary(booking: BookingDto) {
  return html`<table style="border-collapse:collapse;margin:12px 0">
    <tr>
      <td style="padding:2px 12px 2px 0"><strong>Rental</strong></td>
      <td>${booking.listing.title}</td>
    </tr>
    <tr>
      <td style="padding:2px 12px 2px 0"><strong>From</strong></td>
      <td>${when(booking.start)}</td>
    </tr>
    <tr>
      <td style="padding:2px 12px 2px 0"><strong>Until</strong></td>
      <td>${when(booking.end)}</td>
    </tr>
    <tr>
      <td style="padding:2px 12px 2px 0"><strong>Where</strong></td>
      <td>${booking.listing.area}, ${booking.listing.city}</td>
    </tr>
    <tr>
      <td style="padding:2px 12px 2px 0"><strong>Total</strong></td>
      <td>${peso(booking.price.total)} (paid at pick-up)</td>
    </tr>
    ${
      booking.price.deposit
        ? html`<tr>
            <td style="padding:2px 12px 2px 0"><strong>Deposit</strong></td>
            <td>${peso(booking.price.deposit)}, refundable</td>
          </tr>`
        : ''
    }
    ${booking.details.map(
      (line) =>
        html`<tr>
          <td style="padding:2px 12px 2px 0"><strong>${line.label}</strong></td>
          <td>${line.displayValue}</td>
        </tr>`,
    )}
  </table>`;
}

/** To the renter: the request is in, and what happens next. */
export class RenterBookingRequestMail implements Mailable<BookingMailData> {
  render({ booking, link }: BookingMailData): MailContent {
    return {
      subject: `Booking request ${booking.reference} – ${booking.listing.title}`,
      html: html`<div style="${FONT}">
        <p>Hi ${booking.contact.fullName.split(/\s+/)[0]},</p>
        <p>
          Your booking request <strong>${booking.reference}</strong> was sent to
          ${booking.providerName}. They will confirm it soon.
        </p>
        ${summary(booking)}
        <p>
          Pay the owner at pick-up. <a href="${link}">View your booking</a>.
        </p>
        <p>— The Rentivo team</p>
      </div>`,
    };
  }
}

/** To the owner: a renter asked to book their listing. */
export class OwnerBookingRequestMail implements Mailable<BookingMailData> {
  render({ booking, link }: BookingMailData): MailContent {
    return {
      subject: `New booking request ${booking.reference} – ${booking.listing.title}`,
      html: html`<div style="${FONT}">
        <p>
          ${booking.contact.fullName} asked to book
          <strong>${booking.listing.title}</strong>.
        </p>
        ${summary(booking)}
        <p>
          <strong>Renter contact:</strong> ${booking.contact.phone} ·
          ${booking.contact.email}
          ${booking.specialRequests ? html`<br /><strong>Special requests:</strong> ${booking.specialRequests}` : ''}
        </p>
        <p>
          <a href="${link}">Open your owner dashboard</a>. Replying to this
          email writes to the renter.
        </p>
      </div>`,
    };
  }
}

/** Sends the booking request emails in the background; never fails the booking. */
@Injectable()
export class BookingNotifier {
  private readonly logger = new Logger(BookingNotifier.name);

  constructor(
    private readonly mailer: Mailer,
    private readonly bookings: BookingsService,
    private readonly config: AppConfig,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  requested(reference: string): void {
    void this.send(reference).catch((error: unknown) => {
      this.logger.error(
        `Booking email failed for ${reference}: ${error instanceof Error ? error.message : String(error)}`,
      );
    });
  }

  async send(reference: string): Promise<void> {
    const found = await this.bookings.forEmail(reference);
    if (!found) return;
    const { dto, providerUserId } = found;
    const site = this.config.mail.frontendUrl;
    await this.mailer.send(RenterBookingRequestMail, {
      to: { name: dto.contact.fullName, address: dto.contact.email },
      data: { booking: dto, link: `${site}/bookings/${dto.reference}` },
    });
    const owner = providerUserId
      ? await this.dataSource
          .getRepository(User)
          .findOneBy({ id: providerUserId })
      : null;
    if (owner) {
      await this.mailer.send(OwnerBookingRequestMail, {
        to: { name: owner.fullName, address: owner.email },
        replyTo: { name: dto.contact.fullName, address: dto.contact.email },
        data: { booking: dto, link: `${site}/owner/dashboard` },
      });
    }
  }
}
