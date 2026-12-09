/**
 * Storefront booking API, reached via the Shopify App Proxy:
 *   GET  /apps/vigour/bookings?date=YYYY-MM-DD[&serviceId=…]  → services + free slots
 *   GET  /apps/vigour/bookings?nextSlot=true                  → next free slot
 *   POST /apps/vigour/bookings                                → create appointment
 * Every request is signature-verified; the shop comes from Shopify, not the client.
 */
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import prisma from "../db.server";
import {
  FIRST_VISIT_CODE,
  isFirstVisit,
  normalizePromoCode,
  parsePaymentMethod,
  priceBooking,
} from "../services/bookingPayment.server";
import { sendBookingConfirmation } from "../services/bookingEmails.server";
import { createGoogleCalendarEvent } from "../services/googleCalendar.server";
import { getOpeningHours } from "../services/openingHours.server";
import { requireProxyContext } from "../services/proxy.server";
import { getContact } from "../services/studioContact.server";
import { getActiveServices, syncServices } from "../services/serviceCatalog.server";
import {
  addDays,
  findNextFreeSlot,
  getAvailableSlots,
  isValidDateStr,
  isValidTimeStr,
  studioToday,
  studioTimeToUtc,
} from "../services/schedule.server";

const DEFAULT_DURATION_MIN = 60;

const MAX_LEN = { name: 100, email: 254, phone: 40, notes: 1000 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function json(body: unknown, status = 200) {
  // No caching: availability changes with every booking.
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Booking refusals. `code` lets the form show its own text in the page's language
 * (booking-texts-<lang>.json: "error" + code); `error` is the Macedonian fallback.
 */
const ERRORS = {
  Missing: "Недостасуваат задолжителни податоци за резервација.",
  Invalid: "Проверете ги внесените податоци (име, е-пошта, телефон).",
  Payment: "Изберете начин на плаќање.",
  PromoInvalid: "Промо-кодот не е валиден.",
  BadDate: "Невалиден датум или термин.",
  DateRange: "Термините можат да се резервираат до 60 дена однапред.",
  ServiceGone: "Избраниот третман не постои. Освежете ја страната и обидете се повторно.",
  PromoUsed: `Кодот ${FIRST_VISIT_CODE} важи само за прв термин. Избришете го кодот и обидете се повторно.`,
  Taken: "Овој термин е веќе зафатен. Ве молиме изберете друг час.",
  Server: "Грешка при процесирање на резервацијата. Обидете се повторно.",
} as const;

function fail(code: keyof typeof ERRORS, status: number) {
  return json({ error: ERRORS[code], code }, status);
}


export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { shop, admin } = await requireProxyContext(request);

  const url = new URL(request.url);
  const dateStr = url.searchParams.get("date");
  const serviceId = url.searchParams.get("serviceId");
  const nextSlotReq = url.searchParams.get("nextSlot") === "true";

  await syncServices(shop, admin);
  const services = await getActiveServices(shop);

  // Next free slot for the hero banner (based on the shortest, then cheapest, treatment)
  if (nextSlotReq) {
    const featured = services.reduce<(typeof services)[number] | undefined>(
      (best, s) =>
        !best || s.duration < best.duration || (s.duration === best.duration && s.price < best.price) ? s : best,
      undefined,
    );
    const hours = await getOpeningHours(shop, admin);
    const next = await findNextFreeSlot(shop, hours, featured?.duration ?? DEFAULT_DURATION_MIN);
    return json({
      success: true,
      nextSlot: next && {
        date: next.date,
        time: next.time,
        serviceName: featured?.name || "Релакс масажа",
      },
    });
  }

  // Available slots for a date, sized to the chosen service (if given)
  let availableSlots: string[] = [];
  if (dateStr) {
    if (!isValidDateStr(dateStr)) {
      return json({ error: "Невалиден датум." }, 400);
    }
    const selected = serviceId ? services.find((s) => s.id === serviceId) : undefined;
    const hours = await getOpeningHours(shop, admin);
    availableSlots = await getAvailableSlots(shop, hours, dateStr, selected?.duration ?? DEFAULT_DURATION_MIN);
  }

  return json({ success: true, shop, services, availableSlots });
};

export const action = async ({ request }: ActionFunctionArgs) => {
  if (request.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const { shop, admin } = await requireProxyContext(request);

  try {
    const body = await request.json().catch(() => null);
    const { serviceId, date, timeSlot } = body ?? {};
    const customerName = typeof body?.customerName === "string" ? body.customerName.trim() : "";
    const customerEmail = typeof body?.customerEmail === "string" ? body.customerEmail.trim() : "";
    const customerPhone = typeof body?.customerPhone === "string" ? body.customerPhone.trim() : "";
    const notes = typeof body?.notes === "string" ? body.notes.trim() : "";
    // Older cached copies of the form don't send a payment choice: treat that as paying in the studio
    const paymentMethod = body?.paymentMethod == null ? "cash" : parsePaymentMethod(body.paymentMethod);
    const promoCode = normalizePromoCode(body?.promoCode);
    // Language of the page the booking was made on, for the e-mails to the client
    const locale = body?.locale === "en" ? "en" : "mk";

    if (typeof serviceId !== "string" || !serviceId || !customerName || !customerEmail || !date || !timeSlot) {
      return fail("Missing", 400);
    }

    if (
      !EMAIL_RE.test(customerEmail) ||
      customerName.length > MAX_LEN.name ||
      customerEmail.length > MAX_LEN.email ||
      customerPhone.length > MAX_LEN.phone ||
      notes.length > MAX_LEN.notes
    ) {
      return fail("Invalid", 400);
    }

    if (!paymentMethod) {
      return fail("Payment", 400);
    }
    if (promoCode && promoCode !== FIRST_VISIT_CODE) {
      return fail("PromoInvalid", 400);
    }

    if (!isValidDateStr(date) || !isValidTimeStr(timeSlot)) {
      return fail("BadDate", 400);
    }
    const today = studioToday();
    if (date < today || date > addDays(today, 60)) {
      return fail("DateRange", 400);
    }

    // Price from the current Shopify treatment, not a copy up to a minute old
    await syncServices(shop, admin, { force: true });
    const service = await prisma.service.findFirst({ where: { id: serviceId, shop, active: true } });
    if (!service) {
      return fail("ServiceGone", 400);
    }

    const usesFirstVisitCode = promoCode === FIRST_VISIT_CODE;
    if (usesFirstVisitCode && !(await isFirstVisit(shop, customerEmail))) {
      return fail("PromoUsed", 400);
    }
    const price = priceBooking(service.price, paymentMethod, usesFirstVisitCode);

    // Re-check availability (DB + Google Calendar) at booking time
    // Only start times inside today's opening hours are free slots
    const hours = await getOpeningHours(shop, admin);
    const freeSlots = await getAvailableSlots(shop, hours, date, service.duration);
    if (!freeSlots.includes(timeSlot)) {
      return fail("Taken", 409);
    }

    const startTime = studioTimeToUtc(date, timeSlot);
    const endTime = new Date(startTime.getTime() + service.duration * 60_000);

    // Create the appointment, guarding against a parallel booking for the same time
    const appointment = await prisma.$transaction(async (tx) => {
      const clash = await tx.appointment.findFirst({
        where: {
          shop,
          status: { in: ["confirmed", "pending"] },
          startTime: { lt: endTime },
          endTime: { gt: startTime },
        },
      });
      if (clash) return null;

      return tx.appointment.create({
        data: {
          shop,
          serviceId: service.id,
          customerName,
          customerEmail,
          customerPhone: customerPhone || null,
          notes: notes || null,
          startTime,
          endTime,
          status: "confirmed",
          paymentMethod,
          promoCode: usesFirstVisitCode ? FIRST_VISIT_CODE : null,
          listPrice: price.listPrice,
          totalPrice: price.total,
          locale,
        },
        include: { service: true },
      });
    });

    if (!appointment) {
      return fail("Taken", 409);
    }

    // Google Calendar sync (best effort — booking stands even if this fails)
    const contact = await getContact(admin).catch(() => null);
    const googleEventId = await createGoogleCalendarEvent(shop, {
      customerName: appointment.customerName,
      customerEmail: appointment.customerEmail,
      customerPhone: appointment.customerPhone,
      notes: appointment.notes,
      serviceName: service.name,
      startTime,
      endTime,
      paymentMethod,
      promoCode: appointment.promoCode,
      totalPrice: price.total,
      location: contact?.address_mk,
    });
    if (googleEventId) {
      await prisma.appointment.update({ where: { id: appointment.id }, data: { googleEventId } });
    }

    // Confirmation e-mail to the client (in the background: the booking stands either way)
    void sendBookingConfirmation(admin, { ...appointment, service })
      .then((r) => {
        if (!r.sent && r.reason !== "not_configured") console.warn("Booking confirmation e-mail not sent:", r);
      })
      .catch((err) => console.error("Booking confirmation e-mail failed:", err));

    return json(
      {
        success: true,
        message: "Терминот е успешно потврден!",
        payment: {
          method: paymentMethod,
          promoCode: appointment.promoCode,
          listPrice: price.listPrice,
          discount: price.discount,
          total: price.total,
        },
        appointment: { ...appointment, googleEventId },
      },
      201,
    );
  } catch (error) {
    console.error("Error creating appointment:", error);
    return fail("Server", 500);
  }
};
