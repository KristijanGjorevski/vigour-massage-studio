/**
 * Rescheduling ("презакажување") a confirmed booking from the dashboard: the free times on a day for that
 * booking, and moving it there. Same rules as the booking form (opening hours, 60 days ahead, no overlap with
 * other bookings or with busy time in Google Calendar); the booking's own current time counts as free.
 * The booking keeps its length, treatment, price and payment; its Google Calendar event moves with it.
 */
import type { Appointment, Service } from "@prisma/client";
import prisma from "../db.server";
import type { AdminGraphql } from "./serviceCatalog.server";
import { getOpeningHours } from "./openingHours.server";
import {
  addDays,
  getAvailableSlots,
  isValidDateStr,
  isValidTimeStr,
  studioTimeToUtc,
  studioToday,
  type OwnBooking,
} from "./schedule.server";
import { createGoogleCalendarEvent, moveGoogleCalendarEvent } from "./googleCalendar.server";
import { getContact } from "./studioContact.server";

/** As far ahead as the booking form allows. */
export const RESCHEDULE_DAYS_AHEAD = 60;

const WEEKDAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

type Booking = Appointment & { service: Service | null };

const own = (a: Booking): OwnBooking => ({ id: a.id, start: a.startTime, end: a.endTime });
const lengthMinutes = (a: Booking) => Math.round((a.endTime.getTime() - a.startTime.getTime()) / 60_000);

/** The dates the dialog's calendar offers: from today, 60 days ahead, without the days the studio is closed. */
export async function rescheduleWindow(shop: string, admin: AdminGraphql) {
  const hours = await getOpeningHours(shop, admin);
  const today = studioToday();
  return {
    from: today,
    to: addDays(today, RESCHEDULE_DAYS_AHEAD),
    closedDays: WEEKDAY_NAMES.filter((_, day) => !hours.days[day]).join(", "),
  };
}

export type SlotsResult = { ok: true; slots: string[] } | { ok: false; error: string };

/** Free start times on `date` for this booking (its own current time included). */
export async function slotsForBooking(shop: string, admin: AdminGraphql, booking: Booking, date: string): Promise<SlotsResult> {
  if (booking.status !== "confirmed") return { ok: false, error: "Само потврдени термини може да се презакажат." };
  if (!isValidDateStr(date)) return { ok: false, error: "Невалиден датум." };
  const today = studioToday();
  if (date < today || date > addDays(today, RESCHEDULE_DAYS_AHEAD)) {
    return { ok: false, error: `Изберете датум од денес до ${RESCHEDULE_DAYS_AHEAD} дена однапред.` };
  }
  const hours = await getOpeningHours(shop, admin);
  return { ok: true, slots: await getAvailableSlots(shop, hours, date, lengthMinutes(booking), new Date(), own(booking)) };
}

export type RescheduleResult =
  | { ok: true; booking: Booking; previousStart: Date; calendar: "moved" | "created" | "none" | "failed" }
  | { ok: false; error: string };

/** Moves the booking to `date` `time` (studio time) after checking the time is still free. */
export async function rescheduleBooking(
  shop: string,
  admin: AdminGraphql,
  booking: Booking,
  date: string,
  time: string,
): Promise<RescheduleResult> {
  if (!isValidTimeStr(time)) return { ok: false, error: "Изберете слободен час." };
  const free = await slotsForBooking(shop, admin, booking, date);
  if (!free.ok) return free;
  if (!free.slots.includes(time)) {
    return { ok: false, error: "Овој час веќе не е слободен. Изберете друг." };
  }

  const startTime = studioTimeToUtc(date, time);
  if (startTime.getTime() === booking.startTime.getTime()) {
    return { ok: false, error: "Тоа е истиот термин. Изберете друг датум или час." };
  }
  const endTime = new Date(startTime.getTime() + lengthMinutes(booking) * 60_000);

  // Guard against a booking made on the site for the same time while the dialog was open
  const moved = await prisma.$transaction(async (tx) => {
    const clash = await tx.appointment.findFirst({
      where: {
        shop,
        id: { not: booking.id },
        status: { in: ["confirmed", "pending"] },
        startTime: { lt: endTime },
        endTime: { gt: startTime },
      },
    });
    if (clash) return null;
    return tx.appointment.update({
      where: { id: booking.id },
      data: { startTime, endTime },
      include: { service: true },
    });
  });
  if (!moved) return { ok: false, error: "Овој час веќе не е слободен. Изберете друг." };

  // Google Calendar: move the event; if it is gone, write a new one (best effort: the move stands either way)
  let calendar: "moved" | "created" | "none" | "failed" = "none";
  const result = booking.googleEventId
    ? await moveGoogleCalendarEvent(shop, booking.googleEventId, startTime, endTime)
    : "gone";
  if (result === "moved") calendar = "moved";
  else if (result === "failed") calendar = "failed";
  else {
    const contact = await getContact(admin).catch(() => null);
    const eventId = await createGoogleCalendarEvent(shop, {
      customerName: moved.customerName,
      customerEmail: moved.customerEmail,
      customerPhone: moved.customerPhone,
      notes: moved.notes,
      serviceName: moved.service?.name || "Масажен третман",
      startTime,
      endTime,
      paymentMethod: moved.paymentMethod,
      promoCode: moved.promoCode,
      totalPrice: moved.totalPrice,
      location: contact?.address_mk,
    });
    if (eventId) {
      await prisma.appointment.update({ where: { id: moved.id }, data: { googleEventId: eventId } });
      calendar = "created";
    } else {
      // No calendar linked, or Google refused: the old (missing) event id is no use any more
      if (booking.googleEventId) await prisma.appointment.update({ where: { id: moved.id }, data: { googleEventId: null } });
      calendar = booking.googleEventId ? "failed" : "none";
    }
  }
  return { ok: true, booking: moved, previousStart: booking.startTime, calendar };
}
