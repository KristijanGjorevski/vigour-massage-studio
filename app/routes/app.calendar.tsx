import { useEffect } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import {
  connectCalendar,
  disconnectCalendar,
  getCalendarLink,
  getServiceAccountEmail,
  type CalendarCheck,
} from "../services/googleCalendar.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const link = await getCalendarLink(session.shop);
  return {
    robotEmail: getServiceAccountEmail(),
    link: link ? { calendarId: link.calendarId, name: link.calendarName ?? link.calendarId } : null,
  };
};

type ActionResult = { intent: "connect"; check: CalendarCheck } | { intent: "disconnect" } | { intent: "empty" };

export const action = async ({ request }: ActionFunctionArgs): Promise<ActionResult> => {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  if (form.get("intent") === "disconnect") {
    await disconnectCalendar(session.shop);
    return { intent: "disconnect" };
  }
  const calendarId = String(form.get("calendarId") ?? "").trim();
  if (!calendarId) return { intent: "empty" };
  return { intent: "connect", check: await connectCalendar(session.shop, calendarId) };
};

function problem(check: Extract<CalendarCheck, { ok: false }>, robotEmail: string | null) {
  switch (check.reason) {
    case "not_configured":
      return "Робот-сметката за Google не е поставена на серверот. Ова го решава развивачот на апликацијата.";
    case "not_found":
      return `Календарот не е најден или не е споделен со ${robotEmail ?? "робот-сметката"}. Проверете го ID-то и споделувањето.`;
    case "read_only":
      return `Календарот е споделен, но само за читање. Сменете ја дозволата во „Make changes to events“ (Прави промени на настаните).`;
    case "api_disabled":
      return "Google Calendar API не е вклучен во Google Cloud проектот. Ова го решава развивачот на апликацијата.";
    default:
      return `Google не одговори како што треба. Обидете се повторно.${check.detail ? ` (${check.detail})` : ""}`;
  }
}

export default function CalendarPage() {
  const { robotEmail, link } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const saving = useNavigation().state === "submitting";
  const shopify = useAppBridge();

  useEffect(() => {
    if (result?.intent === "connect" && result.check.ok) shopify.toast.show("Календарот е поврзан");
    if (result?.intent === "disconnect") shopify.toast.show("Календарот е исклучен");
  }, [result, shopify]);

  const failed = result?.intent === "connect" && !result.check.ok ? result.check : null;

  return (
    <s-page heading="Календар">
      <s-stack direction="block" gap="base">
        {!robotEmail && (
          <s-banner tone="warning" heading="Google Calendar не е поставен на серверот">
            Недостасува клучот на робот-сметката (GOOGLE_SERVICE_ACCOUNT_FILE или GOOGLE_SERVICE_ACCOUNT_JSON).
          </s-banner>
        )}
        {failed && <s-banner tone="critical">{problem(failed, robotEmail)}</s-banner>}
        {result?.intent === "empty" && <s-banner tone="critical">Внесете го ID-то на календарот.</s-banner>}

        <s-section heading="Каде одат резервациите">
          <s-stack direction="block" gap="base">
            {link ? (
              <s-paragraph>
                Секоја онлајн резервација се запишува во календарот <s-text type="strong">{link.name}</s-text>, а
                зафатените термини од него не може да се резервираат.
              </s-paragraph>
            ) : (
              <s-paragraph>
                Уште не е поврзан календар: резервациите се зачувуваат само во апликацијата.
              </s-paragraph>
            )}
            {link && (
              <Form method="post">
                <input type="hidden" name="intent" value="disconnect" />
                <s-button type="submit" tone="critical" variant="secondary" loading={saving}>
                  Исклучи го календарот
                </s-button>
              </Form>
            )}
          </s-stack>
        </s-section>

        <s-section heading={link ? "Поврзи друг календар" : "Поврзи Google Calendar"}>
          <s-stack direction="block" gap="base">
            <s-ordered-list>
              <s-list-item>
                Во Google Calendar отворете ги поставките на календарот (Settings and sharing).
              </s-list-item>
              <s-list-item>
                Под „Share with specific people or groups“ додајте ја адресата{" "}
                <s-text type="strong">{robotEmail ?? "(не е поставена)"}</s-text> со дозвола „Make changes to events“.
              </s-list-item>
              <s-list-item>
                Под „Integrate calendar“ копирајте го „Calendar ID“ (за главниот календар тоа е вашата Gmail адреса) и
                внесете го подолу.
              </s-list-item>
            </s-ordered-list>
            <Form method="post">
              <s-stack direction="block" gap="base">
                <input type="hidden" name="intent" value="connect" />
                <s-text-field
                  label="Calendar ID"
                  name="calendarId"
                  defaultValue={link?.calendarId ?? ""}
                  placeholder="…@group.calendar.google.com"
                ></s-text-field>
                <s-stack direction="inline" justifyContent="end">
                  <s-button type="submit" variant="primary" loading={saving} disabled={!robotEmail}>
                    Провери и зачувај
                  </s-button>
                </s-stack>
              </s-stack>
            </Form>
          </s-stack>
        </s-section>
      </s-stack>
    </s-page>
  );
}
