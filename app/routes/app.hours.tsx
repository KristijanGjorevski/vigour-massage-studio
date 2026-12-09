import { useEffect } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import { getOpeningHours, parseOpeningHours, saveOpeningHours, type DayHours } from "../services/openingHours.server";

/** Monday first, as the week is read in Macedonia; the numbers are Date.getDay() (0 = Sunday). */
const WEEK = [
  { day: 1, name: "Понеделник" },
  { day: 2, name: "Вторник" },
  { day: 3, name: "Среда" },
  { day: 4, name: "Четврток" },
  { day: 5, name: "Петок" },
  { day: 6, name: "Сабота" },
  { day: 0, name: "Недела" },
];

/** Every half hour from 06:00 to 23:30. */
const TIMES = Array.from({ length: 36 }, (_, i) => {
  const minutes = 6 * 60 + i * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
});

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);
  const hours = await getOpeningHours(session.shop, admin, { fresh: true });
  return { days: hours.days };
};

type ActionResult = { ok: true } | { ok: false; error: string };

export const action = async ({ request }: ActionFunctionArgs): Promise<ActionResult> => {
  const { session, admin } = await authenticate.admin(request);
  const form = await request.formData();
  const days: DayHours[] = [];
  for (let day = 0; day < 7; day++) {
    const open = form.get(`open-${day}`) != null;
    days.push(open ? { open: String(form.get(`from-${day}`)), close: String(form.get(`to-${day}`)) } : null);
  }
  const hours = parseOpeningHours({ days });
  if (!hours) {
    const wrong = WEEK.filter(({ day }) => {
      const d = days[day];
      return d && !(d.open < d.close);
    }).map((w) => w.name);
    return {
      ok: false,
      error: wrong.length
        ? `Времето „до“ мора да е после „од“: ${wrong.join(", ")}.`
        : "Работното време не е зачувано. Проверете ги часовите.",
    };
  }
  try {
    await saveOpeningHours(session.shop, admin, hours);
    return { ok: true };
  } catch (error) {
    console.error(`Vigour opening hours save for ${session.shop}: ${error instanceof Error ? error.message : String(error)}`);
    return { ok: false, error: "Shopify не го прифати работното време. Обидете се повторно." };
  }
};

export default function OpeningHoursPage() {
  const { days } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const saving = useNavigation().state === "submitting";
  const shopify = useAppBridge();

  useEffect(() => {
    if (result?.ok) shopify.toast.show("Работното време е зачувано");
  }, [result, shopify]);

  return (
    <s-page heading="Работно време">
      <Form method="post">
        <s-section heading="Кога е отворено студиото">
          <s-stack direction="block" gap="base">
            <s-paragraph color="subdued">
              Термините за онлајн закажување се менуваат веднаш по зачувувањето, а работното време на
              страницата „Контакт“ за неколку минути. Последниот термин е онолку пред затворање колку што
              трае третманот.
            </s-paragraph>
            {result && !result.ok && <s-banner tone="critical">{result.error}</s-banner>}
            {WEEK.map(({ day, name }) => {
              const hours = days[day];
              return (
                <s-grid key={day} gridTemplateColumns="8rem 7rem 1fr 1fr" gap="base" alignItems="center">
                  <s-text type="strong">{name}</s-text>
                  <s-switch label="Отворено" name={`open-${day}`} value="1" defaultChecked={hours !== null}></s-switch>
                  <s-select label="Од" name={`from-${day}`} value={hours?.open ?? "10:00"}>
                    {TIMES.map((t) => (
                      <s-option key={t} value={t}>
                        {t}
                      </s-option>
                    ))}
                  </s-select>
                  <s-select label="До" name={`to-${day}`} value={hours?.close ?? "18:00"}>
                    {TIMES.map((t) => (
                      <s-option key={t} value={t}>
                        {t}
                      </s-option>
                    ))}
                  </s-select>
                </s-grid>
              );
            })}
            <s-stack direction="inline" justifyContent="end">
              <s-button type="submit" variant="primary" loading={saving}>
                Зачувај
              </s-button>
            </s-stack>
          </s-stack>
        </s-section>
      </Form>
    </s-page>
  );
}
