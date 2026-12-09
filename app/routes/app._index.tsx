import { useState, useEffect, useRef } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useFetcher } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { getActiveServices, syncServices } from "../services/serviceCatalog.server";
import { ensureSeedContent } from "../services/seedContent.server";
import { deleteGoogleCalendarEvent, getCalendarLink } from "../services/googleCalendar.server";
import { sendCancellationNotice } from "../services/bookingEmails.server";
import { mailConfigured } from "../services/mailer.server";

const ALLOWED_STATUSES = ["confirmed", "completed", "cancelled"];

const WEEKDAYS_MK = ["нед", "пон", "вто", "сре", "чет", "пет", "саб"];
const MONTHS_MK = ["јан", "фев", "мар", "апр", "мај", "јун", "јул", "авг", "сеп", "окт", "ное", "дек"];

/** "чет, 10 дек 2026" and "15:00" in studio time. Built by hand: browsers often lack Macedonian date names. */
function studioDateParts(date: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Skopje",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  const y = Number(parts.year), m = Number(parts.month), d = Number(parts.day);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return { date: `${WEEKDAYS_MK[weekday]}, ${d} ${MONTHS_MK[m - 1]} ${y}`, time: `${parts.hour}:${parts.minute}` };
}

/** 1300 → "1.300 ден." */
function formatMKD(amount: number) {
  return `${Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")} ден.`;
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);
  const shop = session.shop;

  // Treatments and programs live in Shopify: create the defaults on first run, then mirror the
  // treatments for booking
  const created = await ensureSeedContent(shop, admin);
  // Just-created treatments can take a moment to show up in Shopify's list: ask up to 3 more times
  await syncServices(shop, admin, { force: true, retriesIfEmpty: created > 0 ? 3 : 0 });
  const services = await getActiveServices(shop);

  // Google Calendar the bookings go to (set on the "Календар" page)
  const calendarLink = await getCalendarLink(shop);

  const appointments = await prisma.appointment.findMany({
    where: { shop },
    include: { service: true },
    orderBy: { startTime: "desc" },
  });

  const now = Date.now();
  // Coming bookings first, soonest on top; then everything else, newest first
  const upcoming = appointments
    .filter((a) => a.status === "confirmed" && a.endTime.getTime() >= now)
    .sort((a, b) => a.startTime.getTime() - b.startTime.getTime());
  const rest = appointments.filter((a) => !upcoming.includes(a));

  const rows = [...upcoming, ...rest].map((a) => {
    const when = studioDateParts(a.startTime);
    const listPrice = a.listPrice ?? a.service?.price ?? 0;
    return {
      id: a.id,
      customerName: a.customerName,
      customerEmail: a.customerEmail,
      customerPhone: a.customerPhone,
      locale: a.locale === "en" ? "en" : "mk",
      notes: a.notes,
      serviceName: a.service?.name || "Масажен третман",
      serviceDetail: `${a.service?.duration ?? 60} мин · ${formatMKD(listPrice)}`,
      date: when.date,
      time: when.time,
      payment: a.paymentMethod === "card" ? "Картичка (−5%)" : a.paymentMethod === "cash" ? "Во студиото" : "—",
      promoCode: a.promoCode,
      toPay: a.totalPrice != null ? formatMKD(a.totalPrice) : null,
      status: a.status,
      inCalendar: !!a.googleEventId,
    };
  });

  return {
    services: services.map((s) => ({ id: s.id, name: s.name, duration: s.duration, price: formatMKD(s.price) })),
    rows,
    isGoogleConnected: !!calendarLink,
    // E-mails to clients are set up in .env (a test inbox in development)
    mailReady: mailConfigured(),
    calendarName: calendarLink?.calendarName ?? calendarLink?.calendarId ?? null,
    metrics: {
      total: appointments.length,
      confirmed: appointments.filter((a) => a.status === "confirmed").length,
      completed: appointments.filter((a) => a.status === "completed").length,
      // The price after discounts when it was recorded at booking, else the service's list price
      revenue: formatMKD(
        appointments
          .filter((a) => a.status !== "cancelled")
          .reduce((sum, a) => sum + (a.totalPrice ?? a.service?.price ?? 0), 0),
      ),
    },
  };
};

type ActionResult = { success: boolean; message?: string; error?: string };

export const action = async ({ request }: ActionFunctionArgs): Promise<ActionResult> => {
  const { session, admin } = await authenticate.admin(request);
  const shop = session.shop;
  const formData = await request.formData();
  const intent = formData.get("intent");
  const appointmentId = String(formData.get("appointmentId") || "");

  // Scoped by shop: an ID from another shop matches nothing
  const appointment = appointmentId
    ? await prisma.appointment.findFirst({ where: { id: appointmentId, shop }, include: { service: true } })
    : null;
  if (!appointment) return { success: false, error: "Терминот не е пронајден." };

  // A cancelled or deleted booking frees its time: remove its event from Google Calendar,
  // which the booking form treats as busy. A completed one keeps its event as a record.
  const removeEvent = async () =>
    !appointment.googleEventId || (await deleteGoogleCalendarEvent(shop, appointment.googleEventId));
  const calendarWarning = " Не успеав да го избришам од Google Calendar: избришете го таму рачно.";

  if (intent === "update_status") {
    const newStatus = String(formData.get("status") || "");
    if (!ALLOWED_STATUSES.includes(newStatus)) return { success: false, error: "Невалиден статус." };

    let eventRemoved = true;
    if (newStatus === "cancelled" && appointment.status !== "cancelled") eventRemoved = await removeEvent();
    await prisma.appointment.update({
      where: { id: appointment.id },
      data: { status: newStatus, ...(newStatus === "cancelled" && eventRemoved ? { googleEventId: null } : {}) },
    });
    if (newStatus === "cancelled") {
      let message = eventRemoved ? "Терминот е откажан." : `Терминот е откажан.${calendarWarning}`;
      if (formData.get("notify") === "1" && appointment.status === "confirmed") {
        const mail = await sendCancellationNotice(admin, appointment, String(formData.get("reason") || ""));
        message += mail.sent ? " Клиентот е известен по е-пошта." : " Е-поштата до клиентот не е испратена.";
      }
      return { success: true, message };
    }
    return { success: true, message: newStatus === "completed" ? "Терминот е означен како завршен." : "Статусот е променет." };
  }

  if (intent === "delete_appointment") {
    const eventRemoved = appointment.status === "confirmed" ? await removeEvent() : true;
    await prisma.appointment.delete({ where: { id: appointment.id } });
    return { success: true, message: eventRemoved ? "Терминот е избришан." : `Терминот е избришан.${calendarWarning}` };
  }

  return { success: false, error: "Невалидна акција." };
};

const STATUS_BADGE = {
  confirmed: { tone: "success", label: "Потврдено" },
  completed: { tone: "info", label: "Завршено" },
  cancelled: { tone: "critical", label: "Откажано" },
} as const;

type Pending = { id: string; intent: "cancel" | "delete"; name: string; email: string; when: string };

export default function VigourDashboard() {
  const { services, rows, isGoogleConnected, calendarName, mailReady, metrics } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<ActionResult>();
  const shopify = useAppBridge();
  const [pending, setPending] = useState<Pending | null>(null);
  const modalForm = useRef<HTMLFormElement>(null);
  const busyId = fetcher.state !== "idle" ? String(fetcher.formData?.get("appointmentId") || "") : null;

  useEffect(() => {
    const text = fetcher.data?.message || fetcher.data?.error;
    if (text && shopify) shopify.toast.show(text, { isError: !fetcher.data?.success });
  }, [fetcher.data, shopify]);

  const setStatus = (appointmentId: string, status: string) =>
    fetcher.submit({ intent: "update_status", appointmentId, status }, { method: "POST" });

  const confirmPending = () => {
    if (!pending) return;
    if (pending.intent === "cancel") {
      const fields = modalForm.current ? new FormData(modalForm.current) : null;
      fetcher.submit(
        {
          intent: "update_status",
          appointmentId: pending.id,
          status: "cancelled",
          notify: fields?.get("notify") === "1" ? "1" : "",
          reason: String(fields?.get("reason") || ""),
        },
        { method: "POST" },
      );
    } else {
      fetcher.submit({ intent: "delete_appointment", appointmentId: pending.id }, { method: "POST" });
    }
  };

  return (
    <s-page heading="Vigour Massage Studio — Контролна табла">
      {isGoogleConnected ? (
        <s-banner tone="success" heading={`Google Calendar: поврзано со „${calendarName}“`}>
          <s-paragraph>Секоја нова резервација се запишува во календарот, а зафатените часови од календарот не се нудат на сајтот.</s-paragraph>
          <s-button slot="secondary-actions" href="/app/calendar">Промени календар</s-button>
        </s-banner>
      ) : (
        <s-banner tone="warning" heading="Google Calendar не е поврзан">
          <s-paragraph>Поврзете го календарот за резервациите автоматски да се запишуваат во него.</s-paragraph>
          <s-button slot="secondary-actions" href="/app/calendar">Поврзи Google Calendar</s-button>
        </s-banner>
      )}

      <s-section heading="Преглед">
        <s-grid gridTemplateColumns="repeat(auto-fit, minmax(160px, 1fr))" gap="base">
          {[
            ["Вкупно резервации", String(metrics.total)],
            ["Активни термини", String(metrics.confirmed)],
            ["Завршени сесии", String(metrics.completed)],
            ["Проценета заработувачка", metrics.revenue],
          ].map(([label, value]) => (
            <s-box key={label} padding="base" background="subdued" borderRadius="base">
              <s-stack gap="small-200">
                <s-text color="subdued">{label}</s-text>
                <s-heading>{value}</s-heading>
              </s-stack>
            </s-box>
          ))}
        </s-grid>
      </s-section>

      <s-section heading={`Термини и резервации (${rows.length})`} padding={rows.length ? "none" : "base"}>
        {rows.length === 0 ? (
          <s-stack gap="small-200">
            <s-paragraph>Нема резервации во моментов.</s-paragraph>
            <s-paragraph color="subdued">Клиентите кои ќе резервираат преку сајтот ќе се појават тука автоматски.</s-paragraph>
          </s-stack>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header listSlot="primary">Клиент</s-table-header>
              <s-table-header listSlot="labeled">Термин</s-table-header>
              <s-table-header listSlot="labeled">Третман</s-table-header>
              <s-table-header listSlot="labeled">Плаќање</s-table-header>
              <s-table-header listSlot="inline">Статус</s-table-header>
              <s-table-header>Акции</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {rows.map((r) => {
                const badge = STATUS_BADGE[r.status as keyof typeof STATUS_BADGE] ?? STATUS_BADGE.confirmed;
                const busy = busyId === r.id;
                return (
                  <s-table-row key={r.id}>
                    <s-table-cell>
                      <s-stack gap="small-300" paddingBlock="small">
                        <s-text type="strong">{r.customerName}</s-text>
                        {r.customerPhone && <s-text color="subdued">{r.customerPhone}</s-text>}
                        <s-text color="subdued">{r.customerEmail}</s-text>
                        {r.notes && <s-text color="subdued">Напомена: {r.notes}</s-text>}
                      </s-stack>
                    </s-table-cell>
                    <s-table-cell>
                      <s-stack gap="small-300">
                        <s-text type="strong">{r.time}</s-text>
                        <s-text color="subdued">{r.date}</s-text>
                      </s-stack>
                    </s-table-cell>
                    <s-table-cell>
                      <s-stack gap="small-300">
                        <s-text>{r.serviceName}</s-text>
                        <s-text color="subdued">{r.serviceDetail}</s-text>
                      </s-stack>
                    </s-table-cell>
                    <s-table-cell>
                      <s-stack gap="small-300">
                        <s-text>{r.payment}</s-text>
                        {r.promoCode && <s-text tone="success">{r.promoCode} (−10%)</s-text>}
                        {r.toPay && <s-text color="subdued">За плаќање: {r.toPay}</s-text>}
                      </s-stack>
                    </s-table-cell>
                    <s-table-cell>
                      <s-stack gap="small-300">
                        <s-badge tone={badge.tone}>{badge.label}</s-badge>
                        {r.inCalendar && <s-text color="subdued">Во календарот</s-text>}
                      </s-stack>
                    </s-table-cell>
                    <s-table-cell>
                      <s-stack direction="inline" gap="small-200">
                        {r.status === "confirmed" ? (
                          <>
                            <s-button onClick={() => setStatus(r.id, "completed")} loading={busy}>
                              Заврши
                            </s-button>
                            <s-button
                              tone="critical"
                              commandFor="confirm-modal"
                              command="--show"
                              disabled={busy}
                              onClick={() => setPending({ id: r.id, intent: "cancel", name: r.customerName, email: r.customerEmail, when: `${r.date} во ${r.time}` })}
                            >
                              Откажи
                            </s-button>
                          </>
                        ) : (
                          <s-button
                            variant="tertiary"
                            commandFor="confirm-modal"
                            command="--show"
                            loading={busy}
                            onClick={() => setPending({ id: r.id, intent: "delete", name: r.customerName, email: r.customerEmail, when: `${r.date} во ${r.time}` })}
                          >
                            Избриши
                          </s-button>
                        )}
                      </s-stack>
                    </s-table-cell>
                  </s-table-row>
                );
              })}
            </s-table-body>
          </s-table>
        )}
      </s-section>

      <s-section heading={`Третмани (${services.length})`}>
        <s-stack gap="base">
          <s-paragraph color="subdued">
            Третманите, цените и времетраењето се уредуваат во Shopify: Content → Metaobjects → Vigour treatment.
            Англискиот превод е во апликацијата Translate & Adapt. Промените се гледаат на сајтот веднаш, а во формата
            за резервација за најмногу 15 минути.
          </s-paragraph>
          <s-unordered-list>
            {services.map((s) => (
              <s-list-item key={s.id}>
                {s.name} · {s.duration} мин · {s.price}
              </s-list-item>
            ))}
          </s-unordered-list>
          <s-stack direction="inline">
            <s-button href="shopify:admin/content/metaobjects" target="_top">
              Уреди ги третманите во Shopify
            </s-button>
          </s-stack>
        </s-stack>
      </s-section>

      <s-modal
        id="confirm-modal"
        heading={pending?.intent === "delete" ? "Избриши го терминот?" : "Откажи го терминот?"}
      >
        {/* Keyed by booking, so the checkbox and reason start fresh for each one */}
        <form ref={modalForm} key={pending?.id ?? "none"} onSubmit={(e) => e.preventDefault()}>
          <s-stack gap="base">
            <s-paragraph>
              {pending &&
                (pending.intent === "cancel"
                  ? `${pending.name}, ${pending.when}. Терминот ќе се избрише и од Google Calendar и часот повторно ќе биде слободен на сајтот.`
                  : `${pending.name}, ${pending.when}. Записот ќе се избрише од апликацијата.`)}
            </s-paragraph>
            {pending?.intent === "cancel" &&
              (mailReady ? (
                <>
                  <s-checkbox
                    name="notify"
                    value="1"
                    defaultChecked
                    label="Испрати е-пошта до клиентот"
                    details={pending.email}
                  ></s-checkbox>
                  <s-text-area
                    name="reason"
                    label="Причина (по избор, ја гледа клиентот)"
                    rows={2}
                    maxLength={500}
                  ></s-text-area>
                </>
              ) : (
                <s-paragraph color="subdued">
                  Е-пошта до клиентите не е поставена, па клиентот нема да биде известен автоматски.
                </s-paragraph>
              ))}
          </s-stack>
        </form>
        <s-button
          slot="primary-action"
          variant="primary"
          tone="critical"
          commandFor="confirm-modal"
          command="--hide"
          onClick={confirmPending}
        >
          {pending?.intent === "delete" ? "Избриши" : "Откажи го терминот"}
        </s-button>
        <s-button slot="secondary-actions" commandFor="confirm-modal" command="--hide">
          Назад
        </s-button>
      </s-modal>
    </s-page>
  );
}
