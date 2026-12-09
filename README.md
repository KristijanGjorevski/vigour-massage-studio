# Vigour Massage Studio

A Shopify app and theme app extension for a massage studio in Skopje: online booking with Google Calendar, a two-language
storefront (Macedonian and English), recovery programs, packages and vouchers, and client e-mails. Everything the studio
changes day to day is edited in Shopify admin, not in code, so the same app can be set up for another studio.

## What it does

### Storefront

Theme app extension `extensions/booking-widget`: 15 app blocks, Macedonian and English.

- Booking form: treatment, date, free times, payment choice (card −5%, first-visit code PRVPAT −10%), confirmation.
- Header and mobile bar with the next free time, hero, pain map, treatments grid, founder, how it works, programs,
  video reels, reviews, packages, first-visit offer, contact section with map, footer.

### Admin

Embedded app, built with Polaris web components.

- Dashboard: bookings with complete, cancel (frees the time, can e-mail the client) and delete; booking metrics.
- **Работно време**: opening hours per day. **Контакт**: phone, Viber, Instagram, address, map.
- **Календар**: link the studio's Google Calendar.
- Treatments, programs, packages and reviews are Shopify metaobjects and products, translated in Translate & Adapt.

### Bookings

- Free times come from the opening hours, existing bookings and busy times in the studio's Google Calendar.
- Each booking is added to the calendar; cancelling removes it.
- The client gets a confirmation e-mail, and a notice if the studio cancels, in the language they booked in.

## Stack

React Router 7 (Shopify app template), Prisma 6 + SQLite, Polaris web components, Liquid theme app extension,
`googleapis` (Calendar), `nodemailer` (e-mail). The storefront talks to the app through the Shopify App Proxy
(`/apps/vigour/*`), and every proxy request is signature-checked.

React Router is pinned to 7.18.2, as in Shopify's template: 7.18.3+ rejects app actions under `shopify app dev` and behind
TLS-terminating proxies (template issue #279).

## Project layout

| Path | What |
| --- | --- |
| `app/routes/app.*.tsx` | Admin pages: dashboard, hours, contact, calendar |
| `app/routes/proxy.*.ts` | Storefront API via the App Proxy: bookings, pain map |
| `app/services/` | Scheduling, Google Calendar, e-mails, contact, opening hours, content seeding |
| `app/content/` | Default content created on first install (treatments, programs, packages, reviews) |
| `extensions/booking-widget/` | Theme app blocks, assets and the `mk`/`en` locales |
| `prisma/` | Database schema and migrations |
| `PROGRESS.md` | Progress log and to-do list |

## Development

Requirements: Node.js 20.19+ or 22.12+, Shopify CLI, a Shopify Partner account and a development store.

```bash
npm install
shopify app dev
```

`shopify app dev` applies the database migrations, starts the app behind a tunnel and installs it on the store.
New metafield or metaobject definitions in `shopify.app.toml` reach the store only after restarting it.

```bash
npm run lint        # ESLint
npx tsc --noEmit    # type check
shopify theme check --path extensions/booking-widget   # Theme Check
```

## Settings (`.env`, never committed)

| Variable | What |
| --- | --- |
| `GOOGLE_SERVICE_ACCOUNT_FILE` | Path to the Google service account's JSON key (development) |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | The same key's JSON, plain or base64 (hosting) |
| `MAIL_TEST_INBOX=1` | Send client e-mails to a fake Ethereal inbox: nobody receives them (development) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | A real mailbox for client e-mails, e.g. Gmail with an app password |
| `MAIL_ONLY_TO` | Optional: send real e-mails only to these addresses (comma-separated), for testing |
| `MAIL_FROM_NAME` | Optional sender name when `MAIL_FROM` isn't set |

Without the mail settings, e-mails are skipped and bookings still work.

### Google Calendar

Once for the app: in a Google Cloud project, enable the Google Calendar API, create a service account and a JSON key.
Per studio: share the calendar with the service account's e-mail ("Make changes to events"), then paste the Calendar ID
on the app's **Календар** page. It checks the access before saving.

## Setting it up for another studio

The studio name comes from the Shopify store name; the contact details, hours and calendar from the app pages; treatments,
programs, packages and reviews from Shopify. Default content is created on first install and then edited in admin.
