import type { LoaderFunctionArgs } from "react-router";
import { redirect, Form, useLoaderData } from "react-router";

import { login } from "../../shopify.server";

import styles from "./styles.module.css";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const url = new URL(request.url);

  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  return { showForm: Boolean(login) };
};

export default function App() {
  const { showForm } = useLoaderData<typeof loader>();

  return (
    <div className={styles.index}>
      <div className={styles.content}>
        <h1 className={styles.heading}>Vigour Massage Studio</h1>
        <p className={styles.text}>
          Апликацијата за резервации, Google Calendar и содржината на сајтот. Отворете ја од Shopify admin или
          најавете се со доменот на продавницата.
        </p>
        {showForm && (
          <Form className={styles.form} method="post" action="/auth/login">
            <label className={styles.label}>
              <span>Домен на продавницата</span>
              <input className={styles.input} type="text" name="shop" />
              <span>на пр. your-store.myshopify.com</span>
            </label>
            <button className={styles.button} type="submit">
              Најава
            </button>
          </Form>
        )}
      </div>
    </div>
  );
}
