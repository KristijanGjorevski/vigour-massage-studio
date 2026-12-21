/**
 * Free times for rescheduling a booking, for the dashboard's "Презакажи" dialog:
 * GET /app/reschedule-slots?appointmentId=…&date=YYYY-MM-DD → { ok, slots } or { ok: false, error }.
 */
import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { slotsForBooking, type SlotsResult } from "../services/reschedule.server";

export const loader = async ({ request }: LoaderFunctionArgs): Promise<SlotsResult> => {
  const { session, admin } = await authenticate.admin(request);
  const url = new URL(request.url);
  const id = url.searchParams.get("appointmentId") || "";
  // Scoped by shop: an ID from another shop matches nothing
  const booking = id ? await prisma.appointment.findFirst({ where: { id, shop: session.shop }, include: { service: true } }) : null;
  if (!booking) return { ok: false, error: "Терминот не е пронајден." };
  return slotsForBooking(session.shop, admin, booking, url.searchParams.get("date") || "");
};
