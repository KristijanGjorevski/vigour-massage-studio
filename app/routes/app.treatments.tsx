import { useEffect } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import { syncServices } from "../services/serviceCatalog.server";
import { listTreatments, removeClip, saveNumbers, uploadClip, type NumberChange } from "../services/treatments.server";
import { CLIP_TYPES, LIMITS, MAX_CLIP_BYTES } from "../content/treatmentLimits";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  return { treatments: await listTreatments(admin) };
};

type ActionResult = { ok: true; message: string } | { ok: false; error: string };

const name = (t: { title: string; variant: string }) => (t.variant ? `${t.title} – ${t.variant}` : t.title);

function inRange(value: FormDataEntryValue | null, limits: { min: number; max: number }) {
  const n = Number(value);
  return Number.isInteger(n) && n >= limits.min && n <= limits.max ? n : null;
}

export const action = async ({ request }: ActionFunctionArgs): Promise<ActionResult> => {
  const { session, admin } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = form.get("intent");
  const treatments = await listTreatments(admin);

  if (intent === "save") {
    const changes: NumberChange[] = [];
    const wrong: string[] = [];
    for (const t of treatments) {
      const minutes = inRange(form.get(`minutes-${t.id}`), LIMITS.minutes);
      const price = inRange(form.get(`price-${t.id}`), LIMITS.price);
      const position = inRange(form.get(`position-${t.id}`), LIMITS.position);
      if (minutes === null || price === null || position === null) {
        wrong.push(name(t));
        continue;
      }
      if (minutes !== t.minutes || price !== t.price || position !== t.position) {
        changes.push({ id: t.id, minutes, price, position });
      }
    }
    if (wrong.length) {
      return {
        ok: false,
        error: `Проверете ги бројките (минути ${LIMITS.minutes.min}–${LIMITS.minutes.max}, цена во цели денари): ${wrong.join(", ")}. Ништо не е зачувано.`,
      };
    }
    if (changes.length === 0) return { ok: true, message: "Нема промени" };
    const errors = await saveNumbers(admin, changes);
    if (errors.length) {
      console.error(`Vigour treatments save for ${session.shop}:`, errors);
      return { ok: false, error: "Shopify не ги прифати сите промени. Освежете ја страницата и обидете се повторно." };
    }
    // The booking form uses the new prices and minutes at once
    await syncServices(session.shop, admin, { force: true });
    return { ok: true, message: `Зачувано (${changes.length})` };
  }

  const treatment = treatments.find((t) => t.id === form.get("id"));
  if (!treatment) return { ok: false, error: "Третманот не е пронајден. Освежете ја страницата." };

  if (intent === "remove-clip") {
    try {
      await removeClip(admin, treatment.id);
      return { ok: true, message: "Клипот е тргнат" };
    } catch (error) {
      console.error(`Vigour clip remove for ${session.shop}: ${String(error)}`);
      return { ok: false, error: "Клипот не е тргнат. Обидете се повторно." };
    }
  }

  if (intent === "clip") {
    const file = form.get("clip");
    if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Изберете видео." };
    if (!CLIP_TYPES.includes(file.type)) return { ok: false, error: "Видеото мора да е MP4, MOV или WebM." };
    if (file.size > MAX_CLIP_BYTES) {
      return { ok: false, error: `Видеото е преголемо (најмногу ${MAX_CLIP_BYTES / 1024 / 1024} MB). Скратете го или намалете го.` };
    }
    try {
      await uploadClip(admin, treatment.id, file, name(treatment));
      return { ok: true, message: `Клипот е поставен: ${name(treatment)}` };
    } catch (error) {
      console.error(`Vigour clip upload for ${session.shop}: ${String(error)}`);
      return { ok: false, error: "Клипот не е поставен. Обидете се повторно, или со помало видео." };
    }
  }

  return { ok: false, error: "Непозната акција." };
};

export default function TreatmentsPage() {
  const { treatments } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const navigation = useNavigation();
  const busyIntent = navigation.state === "submitting" ? navigation.formData?.get("intent") : null;
  const busyId = navigation.formData?.get("id");
  const shopify = useAppBridge();

  useEffect(() => {
    if (result?.ok) shopify.toast.show(result.message);
  }, [result, shopify]);

  return (
    <s-page heading="Третмани">
      {result && !result.ok && <s-banner tone="critical">{result.error}</s-banner>}

      <Form method="post">
        <input type="hidden" name="intent" value="save" />
        <s-section heading="Цени и времетраење">
          <s-stack direction="block" gap="base">
            <s-paragraph color="subdued">
              Новите цени и минути се гледаат на сајтот и во формата за резервација веднаш по зачувувањето.
              „Редослед“ е местото на картичката на страницата „Услуги“ (помал број е погоре).
            </s-paragraph>
            <s-table>
              <s-table-header-row>
                <s-table-header listSlot="primary">Третман</s-table-header>
                <s-table-header listSlot="labeled">Минути</s-table-header>
                <s-table-header listSlot="labeled">Цена (ден.)</s-table-header>
                <s-table-header listSlot="labeled">Редослед</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {treatments.map((t) => (
                  <s-table-row key={t.id}>
                    <s-table-cell>
                      <s-stack direction="block" gap="small-300">
                        <s-text type="strong">{t.title}</s-text>
                        {t.variant && <s-text color="subdued">{t.variant}</s-text>}
                        {t.contactOnly && <s-badge>Само преку Viber / телефон</s-badge>}
                      </s-stack>
                    </s-table-cell>
                    <s-table-cell>
                      <s-number-field
                        label={`Минути: ${name(t)}`}
                        labelAccessibilityVisibility="exclusive"
                        name={`minutes-${t.id}`}
                        value={t.minutes != null ? String(t.minutes) : ""}
                        min={LIMITS.minutes.min}
                        max={LIMITS.minutes.max}
                        step={5}
                      ></s-number-field>
                    </s-table-cell>
                    <s-table-cell>
                      <s-number-field
                        label={`Цена: ${name(t)}`}
                        labelAccessibilityVisibility="exclusive"
                        name={`price-${t.id}`}
                        value={t.price != null ? String(t.price) : ""}
                        min={LIMITS.price.min}
                        max={LIMITS.price.max}
                        step={50}
                      ></s-number-field>
                    </s-table-cell>
                    <s-table-cell>
                      <s-number-field
                        label={`Редослед: ${name(t)}`}
                        labelAccessibilityVisibility="exclusive"
                        name={`position-${t.id}`}
                        value={t.position != null ? String(t.position) : ""}
                        min={LIMITS.position.min}
                        max={LIMITS.position.max}
                      ></s-number-field>
                    </s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
            <s-stack direction="inline" justifyContent="end">
              <s-button type="submit" variant="primary" loading={busyIntent === "save"}>
                Зачувај
              </s-button>
            </s-stack>
          </s-stack>
        </s-section>
      </Form>

      <s-section heading="Клипови за преглед">
        <s-stack direction="block" gap="base">
          <s-paragraph color="subdued">
            Краток клип (5–15 секунди, без звук) се врти на картичката на третманот. MP4, MOV или WebM, најмногу{" "}
            {MAX_CLIP_BYTES / 1024 / 1024} MB. По поставувањето, Shopify го обработува видеото неколку минути.
          </s-paragraph>
          {treatments.map((t) => {
            const busy = busyId === t.id && busyIntent != null;
            return (
              <s-grid key={t.id} gridTemplateColumns="4rem 1fr auto" gap="base" alignItems="center">
                {t.clip?.image ? (
                  <s-thumbnail src={t.clip.image} alt={`Клип: ${name(t)}`} size="small"></s-thumbnail>
                ) : (
                  <s-badge tone={t.clip ? "info" : "neutral"}>{t.clip ? "Се обработува" : "Нема"}</s-badge>
                )}
                <Form method="post" encType="multipart/form-data">
                  <input type="hidden" name="intent" value="clip" />
                  <input type="hidden" name="id" value={t.id} />
                  <s-stack direction="inline" gap="base" alignItems="center">
                    <s-stack direction="block" gap="small-300">
                      <s-text type="strong">{name(t)}</s-text>
                      <input type="file" name="clip" accept={CLIP_TYPES.join(",")} aria-label={`Клип за ${name(t)}`} />
                    </s-stack>
                    <s-button type="submit" loading={busy && busyIntent === "clip"}>
                      Постави клип
                    </s-button>
                  </s-stack>
                </Form>
                {t.clip ? (
                  <Form method="post">
                    <input type="hidden" name="intent" value="remove-clip" />
                    <input type="hidden" name="id" value={t.id} />
                    <s-button type="submit" tone="critical" variant="tertiary" loading={busy && busyIntent === "remove-clip"}>
                      Тргни
                    </s-button>
                  </Form>
                ) : (
                  <span />
                )}
              </s-grid>
            );
          })}
        </s-stack>
      </s-section>

      <s-section heading="Текстови и нови третмани">
        <s-stack direction="block" gap="base">
          <s-paragraph color="subdued">
            Името, описот и новите третмани се уредуваат во Shopify: Content → Metaobjects → Vigour treatment. Англискиот
            превод е во апликацијата Translate & Adapt.
          </s-paragraph>
          <s-stack direction="inline">
            <s-button href="shopify:admin/content/metaobjects" target="_top">
              Отвори во Shopify
            </s-button>
          </s-stack>
        </s-stack>
      </s-section>
    </s-page>
  );
}
