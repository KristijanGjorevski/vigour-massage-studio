/**
 * Google Calendar through a Google service account: one robot account for the whole app, whose key is
 * in GOOGLE_SERVICE_ACCOUNT_FILE (a path, for development) or GOOGLE_SERVICE_ACCOUNT_JSON (the key's
 * JSON, plain or base64, for hosting). A studio shares its calendar with the robot's e-mail ("Make
 * changes to events") and enters the calendar ID on the app's "Календар" page (table CalendarLink).
 * No sign-in, nothing to renew, and it works the same in development and live.
 */
import fs from "node:fs";
import prisma from "../db.server";

// Dynamic import so a missing googleapis package can't break the app's start
let googleModule: typeof import("googleapis") | null = null;

/** HTTP status of a failed Google API call (gaxios puts it in `code` or `response.status`). */
function googleErrorStatus(err: unknown): number | undefined {
  const e = err as { code?: number | string; response?: { status?: number } } | null;
  const code = Number(e?.code ?? e?.response?.status);
  return Number.isFinite(code) ? code : undefined;
}

async function getGoogleApi() {
  if (!googleModule) {
    try {
      googleModule = await import("googleapis");
    } catch (e) {
      console.warn("googleapis package is unavailable", e);
    }
  }
  return googleModule?.google || null;
}

// Full calendar scope: adding a shared calendar to the robot's list (to read its access level) needs it.
// The robot still sees only the calendars a studio shared with it.
const SCOPES = ["https://www.googleapis.com/auth/calendar"];

interface ServiceAccountKey {
  client_email: string;
  private_key: string;
}

let keyCache: { source: string; key: ServiceAccountKey | null } | null = null;

/** The robot account's key from the environment, or null when it is not set up or not valid. */
export function getServiceAccountKey(): ServiceAccountKey | null {
  const file = process.env.GOOGLE_SERVICE_ACCOUNT_FILE?.trim();
  const inline = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  const source = file ? `file:${file}` : inline ? `json:${inline.length}` : "";
  if (keyCache && keyCache.source === source) return keyCache.key;
  let key: ServiceAccountKey | null = null;
  try {
    const raw = file
      ? fs.readFileSync(file, "utf8")
      : inline
        ? inline.startsWith("{")
          ? inline
          : Buffer.from(inline, "base64").toString("utf8")
        : "";
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.client_email === "string" && typeof parsed.private_key === "string") {
        key = { client_email: parsed.client_email, private_key: parsed.private_key };
      }
    }
  } catch (err) {
    console.error("Google service account key could not be read:", err instanceof Error ? err.message : String(err));
  }
  keyCache = { source, key };
  return key;
}

/** The e-mail a studio shares its calendar with, or null when the robot account is not set up. */
export function getServiceAccountEmail(): string | null {
  return getServiceAccountKey()?.client_email ?? null;
}

async function getCalendarApi() {
  const key = getServiceAccountKey();
  const google = await getGoogleApi();
  if (!key || !google) return null;
  const auth = new google.auth.JWT({ email: key.client_email, key: key.private_key, scopes: SCOPES });
  return google.calendar({ version: "v3", auth });
}

/** The calendar this shop's bookings go to, or null when none is set. */
export async function getCalendarLink(shop: string) {
  return prisma.calendarLink.findUnique({ where: { shop } });
}

export type CalendarCheck =
  | { ok: true; calendarId: string; name: string }
  | { ok: false; reason: "not_configured" | "not_found" | "read_only" | "api_disabled" | "error"; detail?: string };

/**
 * Checks that the robot can add events to the calendar and, when it can, saves it for the shop.
 * Adding the calendar to the robot's own calendar list is how its access level is read; it changes
 * nothing for the studio.
 */
export async function connectCalendar(shop: string, calendarIdInput: string): Promise<CalendarCheck> {
  const calendarId = calendarIdInput.trim();
  const calendar = await getCalendarApi();
  if (!calendar) return { ok: false, reason: "not_configured" };
  try {
    let entry;
    try {
      entry = (await calendar.calendarList.get({ calendarId })).data;
    } catch (err) {
      if (googleErrorStatus(err) !== 404) throw err;
      entry = (await calendar.calendarList.insert({ requestBody: { id: calendarId } })).data;
    }
    if (entry.accessRole !== "writer" && entry.accessRole !== "owner") {
      return { ok: false, reason: "read_only", detail: String(entry.accessRole) };
    }
    const name = entry.summaryOverride || entry.summary || calendarId;
    await prisma.calendarLink.upsert({
      where: { shop },
      update: { calendarId, calendarName: name },
      create: { shop, calendarId, calendarName: name },
    });
    return { ok: true, calendarId, name };
  } catch (err) {
    const status = googleErrorStatus(err);
    const text = String((err as { message?: string } | null)?.message ?? err);
    if (status === 403 && /has not been used|is disabled|accessNotConfigured/i.test(text)) {
      return { ok: false, reason: "api_disabled" };
    }
    if (status === 404 || status === 400 || status === 403) return { ok: false, reason: "not_found" };
    console.error("Google Calendar connect failed:", text);
    return { ok: false, reason: "error", detail: text.slice(0, 200) };
  }
}

/** Stops sending bookings to Google Calendar for this shop. */
export async function disconnectCalendar(shop: string) {
  await prisma.calendarLink.deleteMany({ where: { shop } });
}

/** The calendar API and this shop's calendar ID, or null when either is missing. */
async function getShopCalendar(shop: string) {
  const link = await getCalendarLink(shop);
  if (!link) return null;
  const calendar = await getCalendarApi();
  return calendar ? { calendar, calendarId: link.calendarId } : null;
}

/**
 * Busy intervals from Darko's Google Calendar between two instants.
 * Uses the FreeBusy API, so events marked "free"/transparent are ignored and
 * events of any length or start time block every slot they overlap.
 */
export async function getBusyIntervals(
  shop: string,
  timeMin: Date,
  timeMax: Date,
): Promise<{ start: Date; end: Date }[]> {
  try {
    const target = await getShopCalendar(shop);
    if (!target) return [];
    const { calendar, calendarId } = target;
    const response = await calendar.freebusy.query({
      requestBody: {
        timeMin: timeMin.toISOString(),
        timeMax: timeMax.toISOString(),
        timeZone: "Europe/Skopje",
        items: [{ id: calendarId }],
      },
    });

    const busy = response.data.calendars?.[calendarId]?.busy || [];
    return busy
      .filter((b: { start?: string | null; end?: string | null }) => b.start && b.end)
      .map((b: { start?: string | null; end?: string | null }) => ({ start: new Date(b.start!), end: new Date(b.end!) }));
  } catch (err) {
    console.error("Error fetching Google Calendar busy intervals:", err);
    return [];
  }
}

/** "Плаќање: картичка (−5%) · PRVPAT (−10%) · за плаќање 1.112 ден." for the event description. */
function paymentLine(a: { paymentMethod?: string | null; promoCode?: string | null; totalPrice?: number | null }) {
  const method =
    a.paymentMethod === "card" ? "картичка (−5%)" : a.paymentMethod === "cash" ? "во студиото" : "не е избрано";
  const promo = a.promoCode ? ` · ${a.promoCode} (−10%)` : "";
  const total = a.totalPrice != null ? ` · за плаќање ${formatDenars(a.totalPrice)}` : "";
  return `Плаќање: ${method}${promo}${total}`;
}

/** 1112 → "1.112 ден." */
function formatDenars(amount: number) {
  return `${Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")} ден.`;
}

/**
 * Creates an event in Darko's Google Calendar for confirmed appointments
 */
export async function createGoogleCalendarEvent(
  shop: string,
  appointment: {
    customerName: string;
    customerEmail: string;
    customerPhone?: string | null;
    notes?: string | null;
    serviceName: string;
    startTime: Date;
    endTime: Date;
    paymentMethod?: string | null;
    promoCode?: string | null;
    totalPrice?: number | null;
    /** The studio address from the "Контакт" page; empty leaves the event without a location */
    location?: string | null;
  }
): Promise<string | null> {
  try {
    const target = await getShopCalendar(shop);
    if (!target) return null;

    const event = {
      summary: `Масажа: ${appointment.customerName} (${appointment.serviceName})`,
      description: `Клиент: ${appointment.customerName}\nТел: ${appointment.customerPhone || "Не е наведен"}\nЕ-пошта: ${appointment.customerEmail}\nУслуга: ${appointment.serviceName}\n${paymentLine(appointment)}\nНапомена: ${appointment.notes || "Нема"}\n\nVigour Massage Studio - Автоматска онлајн резервација`,
      location: appointment.location?.trim() || undefined,
      start: {
        dateTime: appointment.startTime.toISOString(),
        timeZone: "Europe/Skopje",
      },
      end: {
        dateTime: appointment.endTime.toISOString(),
        timeZone: "Europe/Skopje",
      },
      colorId: "2", // Sage/Green color in Google Calendar
    };

    const res = await target.calendar.events.insert({
      calendarId: target.calendarId,
      requestBody: event,
    });

    return res.data.id || null;
  } catch (err) {
    console.error("Error creating Google Calendar event:", err);
    return null;
  }
}

/**
 * Removes a booking's event from the shop's calendar, so a cancelled time is free again.
 * True when the event is gone (also when someone already deleted it in Google Calendar).
 */
export async function deleteGoogleCalendarEvent(shop: string, eventId: string): Promise<boolean> {
  try {
    const target = await getShopCalendar(shop);
    if (!target) return false;
    await target.calendar.events.delete({ calendarId: target.calendarId, eventId });
    return true;
  } catch (err) {
    const status = googleErrorStatus(err);
    if (status === 404 || status === 410) return true;
    console.error("Error deleting Google Calendar event:", err);
    return false;
  }
}

/**
 * Moves a booking's event to a new time in the shop's calendar (same event, so notes made there stay).
 * "moved"; "gone" when the event no longer exists (deleted in Google Calendar); "failed" otherwise.
 */
export async function moveGoogleCalendarEvent(
  shop: string,
  eventId: string,
  startTime: Date,
  endTime: Date,
): Promise<"moved" | "gone" | "failed"> {
  try {
    const target = await getShopCalendar(shop);
    if (!target) return "failed";
    await target.calendar.events.patch({
      calendarId: target.calendarId,
      eventId,
      requestBody: {
        // An event deleted in Google Calendar is kept there as "cancelled" for a while: the booking still
        // stands, so it comes back at the new time
        status: "confirmed",
        start: { dateTime: startTime.toISOString(), timeZone: "Europe/Skopje" },
        end: { dateTime: endTime.toISOString(), timeZone: "Europe/Skopje" },
      },
    });
    return "moved";
  } catch (err) {
    const status = googleErrorStatus(err);
    if (status === 404 || status === 410) return "gone";
    console.error("Error moving Google Calendar event:", err);
    return "failed";
  }
}
