import { useEffect } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useNavigation } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import { buildContact, getContact, saveContact, EMPTY_CONTACT, type ContactInput } from "../services/studioContact.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  return { contact: await getContact(admin) };
};

type ActionResult =
  | { ok: true }
  | { ok: false; values: ContactInput; errors: Partial<Record<keyof ContactInput, string>>; message?: string };

export const action = async ({ request }: ActionFunctionArgs): Promise<ActionResult> => {
  const { session, admin } = await authenticate.admin(request);
  const form = await request.formData();
  const values = Object.fromEntries(
    (Object.keys(EMPTY_CONTACT) as Array<keyof ContactInput>).map((k) => [k, String(form.get(k) ?? "")]),
  ) as unknown as ContactInput;
  const result = buildContact(values);
  if (!result.ok) return { ok: false, values, errors: result.errors };
  try {
    await saveContact(admin, result.contact);
    return { ok: true };
  } catch (error) {
    console.error(`Vigour contact save for ${session.shop}: ${error instanceof Error ? error.message : String(error)}`);
    return { ok: false, values, errors: {}, message: "Shopify не ги прифати податоците. Обидете се повторно." };
  }
};

export default function ContactPage() {
  const { contact } = useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const saving = useNavigation().state === "submitting";
  const shopify = useAppBridge();
  const values = result && !result.ok ? result.values : contact;
  const errors = result && !result.ok ? result.errors : {};

  useEffect(() => {
    if (result?.ok) shopify.toast.show("Контакт податоците се зачувани");
  }, [result, shopify]);

  return (
    <s-page heading="Контакт">
      <Form method="post">
        <s-stack direction="block" gap="base">
          {result && !result.ok && (
            <s-banner tone="critical">{result.message ?? "Податоците не се зачувани. Проверете ги означените полиња."}</s-banner>
          )}
          <s-section heading="Телефон и пораки">
            <s-stack direction="block" gap="base">
              <s-paragraph color="subdued">
                Се прикажуваат на страницата „Контакт“, во подножјето, во лентата на телефон и кога календарот за
                закажување не се вчитува. Празно поле го крие своето копче. Промените се гледаат на страницата за
                неколку минути.
              </s-paragraph>
              <s-text-field
                label="Телефон"
                name="phone"
                defaultValue={values.phone}
                placeholder="+389 70 123 456"
                details="Како да се прикаже. Може и 070 123 456."
                error={errors.phone}
              ></s-text-field>
              <s-text-field
                label="Viber"
                name="viber"
                defaultValue={values.viber}
                placeholder="Ист како телефонот"
                details="Оставете празно ако е ист број како телефонот."
                error={errors.viber}
              ></s-text-field>
              <s-text-field
                label="Instagram"
                name="instagram"
                defaultValue={values.instagram}
                placeholder="studio.name"
                details="Корисничко име или линк до профилот."
                error={errors.instagram}
              ></s-text-field>
            </s-stack>
          </s-section>
          <s-section heading="Адреса и мапа">
            <s-stack direction="block" gap="base">
              <s-text-field
                label="Адреса (македонски)"
                name="address_mk"
                defaultValue={values.address_mk}
                placeholder="ул. …, Кисела Вода, Скопје"
                error={errors.address_mk}
              ></s-text-field>
              <s-text-field
                label="Адреса (англиски)"
                name="address_en"
                defaultValue={values.address_en}
                placeholder="… Street, Kisela Voda, Skopje"
                details="За англиската верзија на страницата. Празно = македонската адреса."
                error={errors.address_en}
              ></s-text-field>
              <s-text-field
                label="Пребарување на Google Maps"
                name="map_query"
                defaultValue={values.map_query}
                placeholder="Vigour Massage Studio, Skopje"
                details="Што да се пребара на мапата и за „Отвори навигација“: името на студиото како на Google Maps, или адресата."
                error={errors.map_query}
              ></s-text-field>
            </s-stack>
          </s-section>
          <s-stack direction="inline" justifyContent="end">
            <s-button type="submit" variant="primary" loading={saving}>
              Зачувај
            </s-button>
          </s-stack>
        </s-stack>
      </Form>
    </s-page>
  );
}
