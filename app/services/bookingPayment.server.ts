/**
 * Payment choice and discounts for storefront bookings.
 *
 * - Card: 5% off (online through Shopify checkout once cPay is live; until then by card in the studio).
 * - Cash: paid in the studio, no discount.
 * - PRVPAT: 10% off the first visit, on top of the card discount (as in the prototype's checkout).
 *
 * The storefront shows the same numbers in its summary (booking-form.js), but the server decides:
 * the price stored on the appointment is the one computed here.
 */
import prisma from "../db.server";

export type PaymentMethod = "card" | "cash";

export const FIRST_VISIT_CODE = "PRVPAT";
export const CARD_DISCOUNT_PERCENT = 5;
export const FIRST_VISIT_DISCOUNT_PERCENT = 10;

export function parsePaymentMethod(value: unknown): PaymentMethod | null {
  return value === "card" || value === "cash" ? value : null;
}

/** Trimmed, upper-cased promo code, or "" when none was entered. */
export function normalizePromoCode(value: unknown): string {
  return typeof value === "string" ? value.trim().toUpperCase().slice(0, 40) : "";
}

export function priceBooking(listPrice: number, method: PaymentMethod, firstVisitCode: boolean) {
  let total = listPrice;
  if (method === "card") total *= 1 - CARD_DISCOUNT_PERCENT / 100;
  if (firstVisitCode) total *= 1 - FIRST_VISIT_DISCOUNT_PERCENT / 100;
  total = Math.round(total);
  return { listPrice, total, discount: listPrice - total };
}

/**
 * True when this email has never had a booking at this shop that was kept or is still coming.
 * Cancelled bookings don't count. Emails are compared case-insensitively.
 */
export async function isFirstVisit(shop: string, email: string): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Appointment"
    WHERE "shop" = ${shop}
      AND LOWER("customerEmail") = ${email.toLowerCase()}
      AND "status" <> 'cancelled'
    LIMIT 1`;
  return rows.length === 0;
}
