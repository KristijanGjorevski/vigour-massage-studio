# Vigour Massage Studio — Progress Log

Shopify app + theme app extension for **Vigour Massage Studio** (Darko, Skopje).
Also referred to as the **"Najdo studio"** project (claude.ai). All customer-facing copy is Macedonian.

> **Starting a new session?** Read this file first, then `git log`. The "Next steps" section is the to-do list.

---

## Project overview

| Part | Where | What it does |
|---|---|---|
| Admin dashboard | `app/routes/app._index.tsx` | Polaris page: calendar status, booking metrics, bookings table (complete; cancel and delete ask first and free the time in Google Calendar), treatment list |
| Treatments page | `app/routes/app.treatments.tsx` | "Третмани": prices, minutes and order of every treatment in one table, and the preview clip upload |
| Storefront API | `app/routes/proxy.*.ts` | Reached via Shopify App Proxy `/apps/vigour/*` → app `/proxy/*`. `bookings` (services, free slots, next slot, create booking), `pain-map` |
| Scheduling | `app/services/schedule.server.ts` | Europe/Skopje time handling, working slots, overlap-based availability, next free slot |
| Proxy auth | `app/services/proxy.server.ts` | `requireProxyShop()` — verifies Shopify signature, returns trusted shop |
| Google Calendar | `app/services/googleCalendar.server.ts`, `app/routes/app.calendar.tsx` | Google service account (one robot account for the app); the studio shares its calendar with it and enters the calendar ID on the "Календар" page. FreeBusy reads, event creation, event deletion on cancel |
| Theme blocks | `extensions/booking-widget/` | 15 "VM" app blocks: header, mobile bar, hero (live next slot), pain map, services grid, founder, how it works, programs, video reels, reviews, pricing, first-time offer, booking form, contact (Viber-first), footer. Locales `mk` + `en` |
| Data | `prisma/schema.prisma` (SQLite) | Session, Service (mirror of the `$app:service` metaobjects), Appointment, CalendarLink, PainZone. Treatments, programs, packages and reviews live in Shopify |

**Stack:** Shopify React Router app template (React Router 7.18.2 — pinned on purpose, see README), Prisma 6 + SQLite, `googleapis`, `nodemailer`, Polaris web components.

**Business rules currently in code**
- Slots start every 60 min inside the opening hours set on the app's "Работно време" page (Skopje time), and the
  treatment must end by closing time; "next free slot" searches 14 days ahead
- 16 default treatments from Darko's price list (Dec 2026) are created in Shopify on first install (600–3000 ден., 25–90 min),
  then edited on the app's "Третмани" page (prices, minutes, clips) and in admin (texts); the home visit is booked by Viber only

---

## Session log — 2026-11-03

Picked up the codebase built with another AI, analysed it, and worked through the first four fixes.

### 1. Version control — `08cdde0`
- Repo had no commits. Made the initial commit of the existing work.
- Repo-local git identity set: `kikog <kikogjorevski@gmail.com>`.

### 2. Missing database migration — `0f9b719`
- **Problem:** `GoogleAuth`, `Program`, `Exercise`, `PainZone` and `Appointment.googleEventId` existed only in the local `dev.sqlite` (created via `db push`). A fresh/production `prisma migrate deploy` would have built an incomplete DB.
- **Fix:** added `prisma/migrations/20261103120000_add_google_auth_programs_pain_zones`. Verified a brand-new DB built from migrations matches the schema exactly. Local DB marked as applied (no data touched).

### 3. Timezone & overlap fixes — `d996154`
- **Problem:** slot "10:00" was stored as 10:00 **UTC** (= 11:00/12:00 in Skopje) → wrong times in Google Calendar. Conflicts only detected on exact start-time match, so overlapping/odd-time events didn't block slots. Unknown service IDs were silently booked as the cheapest service.
- **Fix:**
  - New `schedule.server.ts`: DST-aware Europe/Skopje ↔ UTC conversion; slot blocked if `[start, start+duration)` overlaps any appointment or Google busy block.
  - Google reads switched to the **FreeBusy API** (respects "free" events, any length); uses the shop's stored `calendarId`; events written with `timeZone: Europe/Skopje`.
  - Booking: validates date/time/slot, rejects unknown services (400), re-checks overlap inside a transaction (409 on clash), past slots rejected.
  - Dashboard shows Skopje times. Booking form passes `serviceId` and refreshes slots when the treatment changes; storefront "today" uses Skopje date.
- **Tested:** 10/10 (summer/winter/DST-day conversion, booking, double-book, fake service, off-grid time, past date, overlap edge).

### 4. Security — `d23ace0`
- **Problems:** public API trusted `?shop=` from the client + wildcard CORS (anyone could create bookings / seed data for any shop); unauthenticated `/api/google-auth` with `state=shop` (anyone could attach their Google account to the shop); OAuth callback used relative `Response.redirect` (throws in Node); Google consent can't load inside the admin iframe; dashboard status/delete not scoped to shop.
- **Fix:**
  - **App Proxy:** `[app_proxy] url="/proxy" prefix="apps" subpath="vigour"` + `write_app_proxy` scope in `shopify.app.toml`. Routes renamed `api.*` → `proxy.*`, each calls `requireProxyShop()` (`authenticate.public.appProxy`). Unsigned/forged → 400, app not installed → 401. CORS removed. Email + length validation on bookings.
  - Theme blocks: removed "Backend App URL" setting; JS calls `/apps/vigour/...` (`data-api-base`). Client no longer sends `shop`.
  - **Google OAuth:** `/api/google-auth` deleted. Connect = authenticated dashboard action (`intent=google_connect`) → opens consent with `window.open(url, "_top")`. State is HMAC-signed (app secret), 10-min expiry. Callback verifies state, redirects to `https://{shop}/admin/apps/{API_KEY}?google=success|google_error=…`; dashboard shows a toast. Redirect URI defaults to `{SHOPIFY_APP_URL}/api/google-callback`; fake client-id fallbacks removed.
  - Dashboard status/delete scoped by shop; status values whitelisted.
- **Tested:** 18/18 (unsigned/forged/tampered proxy requests, not-installed shop, body `shop` spoof ignored, validation, OAuth state forgery/tamper/legacy, redirect URL). Typecheck + production build pass.

---

## Next steps

### A. Required before it works end-to-end (manual, by you)
1. **Run `shopify app dev`** and approve the new `write_app_proxy` scope. Check `https://<store>/apps/vigour/bookings` returns JSON on the dev store.
   - Proxy prefix/subpath only apply to *new* installs — if the dev store already had the app, set it in admin (Settings → Apps → app → App proxy) or reinstall.
2. **Google Calendar** (changed 2026-12-09 from per-shop Google sign-in to a service account: no sign-in screen, no
   "unverified app" warning or Google review, nothing expires, same in dev and live):
   - Once, for the app: in the Google Cloud project enable the Google Calendar API, create a service account and a JSON key.
     Dev: key file outside the repo, `GOOGLE_SERVICE_ACCOUNT_FILE=<path>` in `.env`. Hosting: `GOOGLE_SERVICE_ACCOUNT_JSON`
     (the key's JSON, plain or base64) as a secret.
   - Per studio: share the calendar with the service account's e-mail ("Make changes to events"), then paste the Calendar
     ID on the app's "Календар" page, which checks the access before saving. Then test a booking lands at the right Skopje time.
3. **Production deploy:** `shopify app deploy` (not run yet). Also choose hosting — SQLite is fine for a single server but needs a persistent disk; consider Postgres.

### Design implementation, in phases (do these before the cleanup in B)

Approved design: `docs/design/vigour-prototype.html`. `docs/design/README.md` lists its colours, fonts, pages and business data.
The existing 14 blocks were built from an earlier look, so they must be brought in line with the prototype.
Preview with `shopify app dev` (needs a Shopify login) on the dev store.

Each phase is done in order, on its own git branch. Tick a step when it's done.

#### Phase 1: Audit the current design (no code changes)

- [x] 1.1 Get `shopify app dev` running and add all 14 blocks to a test page on the dev store
- [x] 1.2 Screenshot each block (desktop + phone) next to the same section of the prototype
- [x] 1.3 Write a per-block list of differences into `docs/design/audit.md` (local only, not in git)
- Done 2026-11-21. Results and open decisions are in the local `docs/design/audit.md`.
- Test page: template `page.vigour-audit` in the **development theme only**. View it via the `shopify app dev` theme preview at
  `http://127.0.0.1:9293/pages/contact?view=vigour-audit`.
- Gaps already known:
  - Colours and fonts: code uses Inter + gold `#C5A880`; prototype uses Onest + Cormorant Garamond italic accent, blush `#C7B6A6` / `#8A6A55`, paper `#F7F3EE`
  - Missing entirely: shop, cart and checkout, program tiers, FAQ, hero arch + spine animation, mobile bottom bar, header "slots today" chip + cart icon, open-now pill + hours table, 4-step booking
  - Data mismatch: prototype has hourly slots, Mon–Fri 09–21, Sat 10–16, Sun closed (code: 8 fixed slots, 7 days); prices 800/1300, 1000/1500, 500, 2500 (check seeded prices)

#### Phase 2: Brand foundation

- [x] 2.1 Update `vigour-tokens.css`: colours, fonts (Onest, Cormorant Garamond), radii, shadows
  - Found on the way: the host theme sets its root font size to 10px, so every `rem` in the blocks rendered at ~62%
    (body text 10–12px). All block sizes are now in px. Header breakpoints adjusted so it still fits (full rebuild in 2.3).
- [x] 2.2 Shared buttons, cards and section spacing
  - Buttons: `vm-btn-primary` / `-secondary` (ghost) / `-skin` / `-light` / `-outline-light`, plus `vm-btn-sm`.
    Section padding comes from `--vm-section-pad`; `vm-card` / `vm-section` utilities for the Phase 3 rebuilds.
- [x] 2.3 Header: logo, nav, live "slots today" chip, cart icon, Book button, mobile menu
  - Prototype logo (arch + spine) in the shared `vigour-logo` snippet, used by header and footer.
  - Slot chip is live from the booking calendar (today's free slots, else the next free slot) and stays hidden
    if it can't load, so no placeholder text. Cart count from Liquid, refreshed on the theme's `cart:update` event.
  - Breakpoints: chip above 1320px, menu button from 1060px, MK/EN + Book move into the menu below 640px.
  - The section holding the header is made sticky (`:has()`), because the theme's animated section wrapper
    kept the header from sticking and let the next section cover the phone menu.
  - Fixed: "Продавница" and "Контакт" links never scrolled (block ids have a suffix); in-page links now stop below the header.
  - Store setup later: place the header where it shows on every page and turn off the theme's own header.
- [x] 2.4 Footer
  - Restyled like the prototype (house-green, 4 columns, two columns on phones). Copyright year is automatic.
  - Fixed: the footer links "Пакети и ваучери" and "Контакт" pointed at ids that did not exist. Packages and contact
    sections now have the fixed ids `vm-packages` / `vm-contact`, and in-page jumps stop below the sticky header.
- [x] 2.5 Sticky mobile bottom bar (Book + Viber)
  - New block `VM Mobile Bar` (phones only, up to 760px). It moves itself into `<body>` because the theme's animated
    section wrapper would otherwise break `position: fixed`, and the page gets bottom padding so the footer is not covered.
  - Viber opens `viber://chat?number=38975304171` (same as the other blocks); the Book text follows the MK/EN switch.
  - Store setup later: add this block on every page (next to the header).
  - Found on the way: at 360px the Programs cards were wider than the screen. Fixed (see "Bug fixes" below).
- [x] 2.6 Hero: arch image, spine animation, live next-slot card, rating card
  - Rebuilt like the prototype: light background, headline with the italic accent word, two buttons (booking form, pain map),
    rating line, arch with the animated spine (a studio photo can replace it in the block settings), floating cards.
  - The old dark banner, stats row and "free slots today" pill are gone (the stats come back as the trust strip, 3.1).
  - Next-slot card is live from the calendar ("Утре во 10:00"); with no slot or no connection it says "Види го календарот", never a made-up time.
    Clicking it now pre-selects that date and time in the booking form (the old link put the date in a part of the address the form never read).
  - Fixed: the pain map section had a suffixed id, so the "Каде те боли?" button could not find it; it is now `#vm-painmap`.
  - Known: the card shows the next slot for the shortest treatment; if the form's selected treatment is longer, that exact time may not be offered and nothing is pre-selected.
- [x] 2.7 Macedonian + English: the interface texts of all blocks come from the `mk` / `en` locale files
  - Texts live in `extensions/booking-widget/locales/mk.json` and `en.default.json` (same 183 keys in both; English is the fallback file).
    Blocks use `{{ 'key' | t }}`. A text the merchant typed in the theme editor still wins, in both languages; when the field is empty the
    locale text is used (snippet `vigour-text`). Prices go through the snippet `vigour-price` (`1.300 ден.` / `1,300 MKD`).
  - The MK/EN switch is now the store's own language switch (snippet `vigour-lang-switcher`, a Shopify localization form). It reloads the
    page in the other language and is hidden while the store has only one language. The old browser-side switch (`vm_language`,
    the `vigour:language-changed` event) is gone.
  - Scripts no longer hold texts. The header, hero and reviews blocks write the few texts their script needs into a JSON `<script>`
    in the page language; the pain map and the booking form load longer texts from one file per language in `assets/`
    (`pain-zones-mk|en.json`, `booking-texts-mk|en.json`).
  - The Macedonian output is word-for-word the same as before (checked by rendering the old and new blocks and comparing the text).
  - **Store setup (manual, in Shopify admin → Settings → Languages):** add Macedonian and make it the default language, publish English
    as the second language. Until then the storefront shows the English fallback texts and no switch.
    **Also add the languages to the market** (Admin → Markets → the market → Domain / language): a language that is published but not
    in any market is not offered, and the MK/EN switch stays hidden. Done 2026-11-27: the one market ("United States", which also includes
    North Macedonia) offers Macedonian (default, no prefix) and English (`/en`). A North Macedonia market comes with Phase 5.
  - **Shopify limits that shaped this** (enforced when `shopify app dev` / `deploy` uploads the extension, checked 2026-11-26):
    - **15 KB per locale file.** `mk.json` is 13.8 KB (Cyrillic is 2 bytes a character), so there is almost no room left. Do not add
      long texts to it. Keep it one key per line without indentation, and run the key check (below) before committing.
    - **100 KB of Liquid across the whole extension** (now 89.5 KB). Phase 3 and 4 will hit this, so new sections must stay lean.
    - A `}` inside a string in `{{ ... }}` ends the tag early on Shopify's server (the local checks do not catch it). Placeholders
      handed to scripts therefore use `[name]`, never `{name}`.
  - **Still Macedonian in the English version, on purpose:** the card texts of the services grid, programs, reviews and packages (and the
    service names, which come from the Service table and are matched by name). They are content, too long for a locale file, and
    Phase 3 rebuilds them. Do that rebuild with merchant-editable data that Shopify can translate (block settings or metaobjects, then
    translate them in Shopify admin), not with locale files. Also not translated: text typed into block settings; the theme-editor
    labels (English).
  - Key check (scratch script, not in the repo): every key used exists in both files, no unused keys, same placeholders, both files
    under 14 KB, Liquid total under 95 KB.
- [ ] 2.8 Theme settings pass: make the pages we don't rebuild match the brand
  - The store runs on the Horizon theme ("Updated copy of Horizon"). Product, collection, cart, search, account and 404 pages stay
    Horizon's own, so they must look on-brand and not half-default.
  - Admin → Online Store → Themes → Customize → Theme settings: set colours (paper `#F7F3EE`, house-green, blush `#C7B6A6` / `#8A6A55`),
    fonts (Onest + Cormorant Garamond; if Onest is not in Shopify's font picker, load it in the theme code), buttons and corner radius
    to the prototype values in `docs/design/README.md`.
  - Checkout: Settings → Checkout and customer accounts → Customize (logo, colours, fonts, corner radius only; Shopify controls the layout).
  - Anything the settings cannot reach (layout differences on product, cart, 404) gets decided in Phase 5, as a VM block or a small
    theme code edit. Re-check these pages again in 7.1.
  - Theme cleanup done 2026-11-27: the theme's own header, announcement bar, hero and featured collection were removed from the theme code
    (`sections/header-group.json`, `templates/index.json` now empty), so the VM header is the only header and Home starts empty.
    The theme code lives only in the store. Pull it with `shopify theme pull` into a folder outside this repo if needed.
  - Applied 2026-11-27 (in `config/settings_data.json`, pushed to the live theme; the originals are backed up outside the repo):
    - Colours: paper `#F7F3EE` background, ink `#1B2724` text, green `#2F5A51` (primary buttons and selected chips), line `#E4DBD2` (borders).
    - Buttons: pills (radius 100). Primary green with white text; secondary outlined in house green `#243F3A`. Inputs radius 14, product images 24,
      cards 16, chips and badges pills. Sale badge `#8A6A55`, sold-out badge `#DDD2C8`. Paragraph text 16.
    - Fonts: **Onest and Cormorant Garamond are not in Shopify's font library** (every handle is rejected), so the snippet
      `snippets/vigour-fonts.liquid` (rendered from `layout/theme.liquid`) loads them from Google Fonts and sets the theme's `--font-body--family`,
      `--font-subheading--family` and `--font-accent--family`. The fonts chosen in Theme settings are the fallback: Manrope (body), Montserrat 700
      (headings, the same as the blocks) and Playfair Display italic (accent).
  - Still open for 2.8:
    - Look at the theme's own pages in a browser (cart, product, collection, search, login, 404). The first automated look was blocked by Cloudflare's
      "verify you are human" check, after many automated runs. Wait before testing again and keep runs few.
    - The store has no products yet, so the product page and a filled cart cannot be looked at. A test product (or the real ones from Phase 5) is needed.
    - Horizon has no Macedonian text file (`locales/mk.json`), so the theme's own words (cart, search, login, 404, buttons) show in English on the
      Macedonian pages. Translate them in Shopify admin (Online Store → Themes → … → Edit default theme content, or Translate & Adapt), or add the file.
    - Checkout branding (Settings → Checkout and customer accounts → Customize) is not done yet.

#### Phase 3: Home page sections

- [x] 3.1 Trust strip (4 stats)
  - Added the `VM Trust Strip` theme block, matching the prototype's 4-column desktop and 2-column phone layout.
  - The four values and labels are editable in the theme editor and fall back to Macedonian/English locale texts.
  - Desktop, phone and placeholder content follow the shared Vigour tokens and spacing; no live Google or booking data is made up.
- [x] 3.2 Pain map: 7 zones, each recommends a treatment + a program
  - Rebuilt the recommendation area so each of the 7 zones shows a massage, a short at-home exercise and a paid-program CTA.
  - Added a medical disclaimer and a single-column fallback at 520px and below to prevent the old 320px overflow.
- [x] 3.3 Services: restyle the 6 separate cards (decided 2026-11-22: no back/full-body toggle; Premium is 75 min), video popup
  - Restyled the 6 approved service cards as horizontal prototype-style rows, with a 190px media column and full card details.
  - The cards move to a compact media/body layout on tablets and stack cleanly on phones; category filtering and booking pre-selection stay intact.
- [x] 3.4 Video reels (9:16, swipe on phone)
  - Restyled the 4 reels with distinct prototype tonal thumbnails and left-aligned 9:16 cards.
  - Phone layout now uses a horizontal snap carousel, with keyboard-accessible reel buttons and Escape-close video modal behavior.
- [x] 3.5 How it works (4 steps)
  - Expanded the process from 3 to 4 steps, with card payment or in-studio cash as the final choice.
  - Restyled it as a simpler left-aligned 4-column desktop layout that stacks on phones.
- [x] 3.6 Founder section
  - The founder portrait now uses the prototype's arch-to-rounded-bottom shape and keeps the certification card off-screen on phones.
- [x] 3.7 Reviews carousel
  - Added a clear Google rating summary beside the review section heading; placeholders remain marked for replacement with real reviews.
- [x] 3.8 First-visit offer band (code PRVPAT)
  - **Removed on 2026-12-21** (block deleted): see Phase 11.
  - Existing offer band is aligned with the prototype's house-green CTA band, promo code, booking and Viber actions.
- [x] 3.9 Contact: hours table, open-now pill, map, message form, FAQ
  - Added live Skopje open/closed status, Shopify contact-form fields and five FAQ items alongside the existing map and Viber-first channels.

#### Phase 4: Booking flow

- [x] 4.1 Update `schedule.server.ts`: opening hours, hourly slots, Sundays closed
  - Weekdays now use 09:00–21:00, Saturday 10:00–16:00 and Sunday is closed; long treatments are excluded after closing.
- [x] 4.2 Service options: back / full body, each with its own duration and price
- [x] 4.3 Step 1: choose treatment
- [x] 4.4 Step 2: calendar (60 days ahead) + slot grid
  - Native date selection is limited to today through 60 days ahead and slots refresh for the chosen treatment duration.
- [x] 4.5 Step 3: your details
- [x] 4.6 Step 4: payment choice (card −5% or in studio) + PRVPAT −10% for first visits
  - **Replaced on 2026-12-21** by cash only, no discounts: see Phase 11.
  - Added card/in-studio choices and PRVPAT capture; server returns the selected payment and discount.
  - Finished 2026-12-03 (the first version only echoed the choice back and saved nothing):
    - Each appointment stores `paymentMethod` (`card` / `cash`, empty for older bookings), `promoCode`, `listPrice` and `totalPrice`
      (migration `20261203…_add_appointment_payment`). Rules in `app/services/bookingPayment.server.ts`: card −5%, PRVPAT −10% on top
      (as in the prototype's checkout), rounded to whole denars. 1.300 ден.: card 1.235, cash + PRVPAT 1.170, card + PRVPAT 1.112.
    - PRVPAT is checked on the server: only for an email with no earlier booking at the shop (cancelled ones don't count, case ignored).
      An unknown code or a used PRVPAT returns a message and no booking is made; the customer can clear the code and book again.
    - Dashboard: new "Плаќање" column (method, PRVPAT, amount to pay). Revenue uses the price after discounts when it was recorded.
      Google Calendar events get a "Плаќање: …" line.
    - Booking form: the summary shows the total ("Вкупно: 1.112 ден. (наместо 1.300 ден.)") and updates with the payment choice and code.
      The receipt shows payment and amount to pay, and escapes what the customer typed.
    - Fixed: the summary went blank after the first change, because the script read `summaryPayCard` etc. while the text files had
      `summary_pay_card`. The text files now use the script's names; their unused keys are gone.
    - Card payment is not charged online yet (needs cPay, 5.2). Until then "card" means paying by card in the studio with 5% off, as the
      form's texts already say. Decide with Darko whether the 5% stays for card-in-studio once online payment exists.
    - Tested: 9/9 (each price combination, PRVPAT reuse with other letter case, unknown code, unknown method, old form without a
      method, PRVPAT after a cancelled booking, Sunday still refused); browser and server totals match for every price 100–10.000.
- [x] 4.7 Booking summary + confirmation screen
  - Added a live sticky summary for treatment, date/time and payment, while retaining the confirmation receipt after booking.

#### Phase 5: Shop and payments (needs decisions first)

- [x] 5.1 Decide the payment gateway. The prototype says cPay (CaSys); Shopify Payments isn't available in North Macedonia
  - Decision: cPay / CaSys. Merchant account, gateway activation and Shopify payment-provider configuration remain external manual setup.
- [x] 5.2 Decide how online booking payments work: Shopify checkout or handled by the app
  - Decision: Shopify checkout. Final implementation depends on cPay provider activation and a draft-order/payment test.
- [x] 5.3 Programs as Shopify products with two tiers (Онлајн / Онлајн + студио)
  - Done in T9 (below).
- [x] 5.4 Session packs, gift vouchers and equipment as Shopify products
  - The VM Pricing block now accepts a Shopify collection and renders real products with add-to-cart actions. Temporary cards remain as fallback until the collection is selected.
- [x] 5.5 Cart and checkout
  - Shopify cart/checkout remains the cart surface; Horizon themes and cPay payment-provider configuration must be completed in the Shopify admin.

#### Phase 6: Pages and navigation

Started early (2026-11-27), before Phases 3 to 5, so the real site can be checked page by page while the blocks are rebuilt.
The pages use the existing blocks; Phases 3 and 4 improve them in place.

- [x] 6.1 Create the Shopify pages: home, services, programs, shop, booking, contact
  - Admin pages `services`, `programs`, `shop`, `booking`, `contact` (the handles must match: the header, footer and buttons link to
    `/pages/<handle>`). Home is the theme's `index.json`. The links are built from `routes.root_url`, so they keep the language prefix (`/en/pages/…`).
- [x] 6.2 Place the app blocks on each page
  - Templates in the theme (`templates/index.json`, `page.services|programs|shop|booking|contact.json`), one generic Section per VM block, full width.
    Home: hero, pain map, services, reels, how it works, programs, founder, reviews, first-time offer. Services: services + offer.
    Programs: programs + reviews. Shop: pricing block (a stand-in until Phase 5 builds real products and collections). Booking: booking form.
    Contact: contact block (Horizon's contact form is gone; the message form comes with 3.9).
  - Still missing against the prototype: trust strip (3.1) on Home, FAQ and message form (3.9) on Contact.
- [x] 6.3 Set up the header and footer menus
  - VM Header Nav and VM Mobile Bar sit in the theme's header group, VM Footer in the footer group (shown on every page, full width).
    The theme's own header, announcement bar, hero, featured collection and footer are removed. The links inside the blocks do the navigation,
    so the theme's menus are not used.
  - Booking is its own page. The hero's next-slot card, the pain-map treatment button and the services cards open it with `?date=&time=` or
    `?service=`, and the form pre-selects them (`booking-form.js`).
- How to test: use the live storefront `https://<store>.myshopify.com` (store password needed while it is protected), not `127.0.0.1:9293`.
  That preview serves an older development theme without our templates.
- The theme code (templates, header and footer groups) lives only in the store. Pull it with `shopify theme pull` into a folder outside this repo.

#### Phase 7: Final check

- [ ] 7.1 Compare phone (≤480px) and desktop screenshots against the prototype
- [ ] 7.2 Lighthouse speed and accessibility check
- [ ] 7.3 Keyboard navigation, focus rings and reduced-motion support
- [ ] 7.4 Swap placeholders for real content: photos and video, founder portrait, address, Google reviews and rating, real video IDs

#### Final notices: review with Darko after all other steps (not bugs)

Decided 2026-11-23: these stay as they are until the end, because texts, massages and the number of cards may still change.

- **Ratings and claims:** the hero's "4,9 на Google" and rating card "4,9 од 5 · 40+ рецензии" are the prototype's placeholder numbers (editable in the hero block settings, or hide the card). The founder section's "600+ treatments" and "certified", and the trust strip's "4,9 ★" (3.1), need the same check. Replace with real, provable numbers or remove.
- **Texts, massages and cards:** some texts and massages may change and the number of cards may go lower. When that happens, re-check everything that lists them: services grid, booking form select, footer "Услуги" links, pain-map recommendations, seeded services (`proxy.bookings.ts`, `app._index.tsx`), prices in the shop.
- **Placeholder videos:** program and reel videos all use the test YouTube ID `dQw4w9WgXcQ` (the embed shows "This video is unavailable"). Replace with Darko's real videos (see 7.4 and the Step 5 list).

#### Bug fixes (from the 2026-11-23 bug clip)

- [x] Programs cards: grid minimum is now `min(100%, 300px)` and padding, gap and title size scale with the screen, so no card is ever wider than the screen.
- [x] Booking form: when the calendar can't be reached it shows a message (Retry, Viber, phone) instead of made-up services and times. If only the slots for a chosen date fail, it shows a message with Retry inside the form.

#### Phase 8: Every text on the site in both languages (started 2026-12-07)

Goal: switching MK/EN changes **every** text on the site, including the content Darko edits. Content moves into Shopify, where Darko
edits it in admin and translates it in Translate & Adapt. Locale files stay for the short interface texts only.

Done so far (branch `feat/translatable-services-programs`, not committed yet):
- [x] Store languages: Macedonian is the default, English is published under `/en` (switched 2026-12-08). The Macedonian texts lost
  in the switch were restored: 13 theme texts (404, cart, collections, password, product), page titles (Услуги, Програми, Резервација,
  Продавница, Контакт) and the home collection (Почетна страница), each with its English translation.
- [x] T1 Treatment and exercise types in Shopify (`$app:service`, `$app:exercise`, program product fields) in `shopify.app.toml`.
- [x] T2–T5 The 6 default treatments in one shared file (`app/content/defaults.server.ts`). They are created in Shopify on first
  dashboard load with their English translations, and copied into the Service table for booking (cached 15 min, checked again before
  every booking). The dashboard's add-service form is replaced by a link to Shopify admin.
- [x] Step-1 test (2026-12-08): the theme block reads the treatments with `metaobjects['$app:service']` and gets English in `/en`
  ("Foot Massage") and Macedonian on the default site ("Масажа на Стапала"). Shopify returns them in no set order, so blocks must
  sort them by the `position` field.

To do:
- [x] **Fix:** reading the list right after creating the treatments can return an empty list; the app then kept its old copy
  (on 2026-12-08 the booking form offered only a deleted test treatment until a manual re-sync). An empty list is no longer
  cached, and the dashboard asks up to 3 more times after creating the treatments.
- [x] T7 **Services cards in both languages** (seen 2026-12-08: the cards on Услуги were Macedonian in the English version too).
  The cards are built from the treatments in Shopify, sorted by `position`; the badge picks the card's colours and video label.
  "Book appointment" links carry the handle (`?service=relax-full`) and the booking form selects the treatment by it. A new
  browser suite `services-cards.mjs` checks MK and EN (21 checks).
- [x] T8 The booking form's list shows the treatment names in the page's language (the block passes the translated names by
  handle; the calendar and dashboard keep the Macedonian names). The pain map's Book button selects the treatment by handle
  (`SERVICE_BY_ZONE`). The footer service links were already in both languages. `services-cards.mjs` now has 27 checks.
- [x] T9 **Programs are Shopify products.** On first dashboard load the app creates the prototype's 4 programs (Здрав грб,
  Врат и рамена, Силно колено, Мобилност 30+) as active Online Store products tagged `vigour-program`: package option
  "Онлајн" / "Онлајн + студио" with MKD prices, digital (no shipping), description with who it is for and the weekly plan,
  and metafields for weeks, videos, minutes a day, level and the studio note. Their exercises are `$app:exercise`
  metaobjects (an intro video first, the free one; video IDs empty until Darko adds them). A "Програми" collection
  (`/collections/programs`) picks them up by tag. English is registered for every text. Runs once: it never overwrites
  edits and never brings back a deleted program. Needs the new `write_publications` scope.
- [x] T10 **The programs section shows the program products** from the "programs" collection (oldest first), like the
  prototype: preview, weeks / videos / minutes a day / level, the description, the exercise list (the first free, the rest
  locked: their video IDs never reach the page), the two packages with prices, and Buy (Shopify's product form). Prices use
  the site's format (1.990 ден. / 1,990 MKD). "Programs shown" setting (1–8). App-owned fields are read as
  `product.metafields['$app']`: a bare `app` namespace is a public one. Its short labels sit in the block because `mk.json`
  is at its size limit. New browser suite `programs.mjs` (36 checks, MK + EN, real add to cart).
- [x] T11 Removed the old exercises route (`/apps/vigour/exercises`) and the Program/Exercise tables (migration
  `20261209120000_remove_programs_exercises`); programs and exercises live only in Shopify now.
- [x] **Full language check** (2026-12-09): a scan of every storefront page in MK and EN (home, services, programs, shop,
  booking, contact, cart, all products, search, 404, policies, a product page, the password page), visible and hidden text,
  labels and page titles. Fixed:
  - EN booking form: the chosen treatment's description and the summary line were the API's Macedonian; the page now
    sends each treatment's name and description in its language.
  - Shop page: the three Macedonian sample cards became real products (tag `vigour-package`, collection `packages`) with
    English, created by the app like the programs; the block shows them with add to cart.
  - "Buy it now" (Shopify's express checkout, no Macedonian) hidden on the product page (live theme, product template).
  Decided: Shopify's own parts (cart, product page, search, checkout) show prices as "ден." in English too; the store has
  one money format for all languages. Our own sections show "MKD" in English.
  Still open:
  - "Availability" / "Price" filter labels on MK pages: translate in the Search & Discovery app.
  - Privacy policy is Shopify's English template; refund and terms policies don't exist yet (Darko, before launch).
  - Password page text is English (goes away at launch). Emails and checkout were not scanned.
- [x] Pain map prices: each zone's price and minutes (e.g. "800 - 1,000 MKD", "45 min") are the lowest–highest of its
  treatments in Shopify (`SERVICES_FOR_PRICE` in `pain-map.js`), so a price change in admin shows up there too; hidden when
  the zone's treatments are gone. The zone texts stay in `pain-zones-mk|en.json`. Which treatments a zone recommends is still
  set in code.

#### Phase 9: Client information, in one place (added 2026-12-08)

Goal: the store runs on the client's details and accounts, not the developer's, and a store for the next client needs no code
changes. The collected details live **outside this repo** (it is public): `../client-info/<client>.md`, with `TEMPLATE.md` for
new clients.

- [ ] 9.1 Gather the client's details and content (checklist in the client file): address, hours, e-mail, photos, videos, texts.
  Basics received 2026-12-08: store name, owner, mobile, Instagram, area, map link, working days (Mon–Sat).
- [x] 9.2 **Contact details the client edits himself** (done 2026-12-09). The app's "Контакт" page (phone, Viber, Instagram,
  address in MK and EN, what to search on Google Maps) saves them as an app-data metafield `vigour.contact`, with the call,
  Viber, Instagram and map links worked out on save. The contact section (Viber card, phone, Instagram, map, address,
  directions), footer, mobile bar, booking fallback, first-visit offer and the founder's Instagram button read it; an empty
  field hides its button. The block settings that held a phone, Viber or map are gone, and no contact detail is left in the
  code. Hours are 9.3. E-mail: the contact form already goes to the store's contact e-mail (Settings → General, 9.4).
- [x] **Reviews editable in admin, with English** (done 2026-12-09). Content → Metaobjects → "Vigour review" (name, review,
  treatment and area, stars, order), translated in Translate & Adapt. The app creates the four sample reviews with English
  on first run (only while the shop has no reviews). The rating summary ("4,9 · 40+ рецензии") is two block settings; empty
  rating hides it. The sample reviews and numbers are placeholders until Darko's real Google reviews (7.4).
- [x] 9.3 **Opening hours the client edits himself** (done 2026-12-09). The app's "Работно време" page (open/closed,
  from, to for each day) saves them as an app-data metafield `vigour.opening_hours` on the app installation; the booking
  slots, the contact section's hours lines and "open now" all read it. Defaults (Mon–Sat 10–22, Sun 12–18) are saved on
  install. Booking follows a save at once; the contact page within about 3 minutes. A shop metafield was tried first, but
  it reached the storefront 7+ minutes late and the MK and EN pages lagged differently. Later: days off.
- [x] **Bookings tested live, dashboard rebuilt** (2026-12-09). Real bookings through the MK and EN forms reach the database
  and "Vigour термини" at the right Skopje time; a busy time in Google is not offered; PRVPAT twice and a double booking are
  refused. Fixes from the test: cancelling (or deleting a confirmed booking) now deletes its Google event, so the time is free
  again on the site (before, it stayed blocked); booking refusals carry a `code` and the form shows them in the page's
  language (they were Macedonian on /en); the event location is the address from the "Контакт" page. The dashboard is
  rebuilt with Polaris components (its CSS module was not applied in admin): Macedonian dates and prices formatted on the
  server, coming bookings first, a confirm dialog for cancel and delete. The Google Calendar and theme-block tabs are gone
  (the "Календар" page replaces the first; the second was out of date).
- [x] **E-mails to the client** (2026-12-09). A confirmation right after booking (treatment, date, time, payment, amount,
  address, Google Maps button, phone/Viber to change), and a notice when the studio cancels: the dashboard's cancel dialog
  has "Испрати е-пошта до клиентот" (off by default since 2026-12-21: the studio phones the client first) and an optional reason the client sees, plus a "book a new time"
  button. Each e-mail is in the language of the page the booking was made on (new `Appointment.locale`; English treatment
  names from Translate & Adapt); the studio name, site address and contact come from Shopify. Sending
  (`app/services/mailer.server.ts`, nodemailer) is off unless `.env` sets it: `MAIL_TEST_INBOX=1` = Ethereal fake inbox
  (dev; preview links in the log and `<temp>/vigour-mail-previews.log`), or `SMTP_HOST/PORT/USER/PASS` + `MAIL_FROM` for a
  real mailbox; `MAIL_ONLY_TO` limits real sending while testing. Planned sender: a studio Gmail Darko owns, with an app
  password (smtp.gmail.com, 465). The e-mails sign with the Shopify store name (now "Vigour").
- [x] **Rescheduling from the dashboard** (2026-12-14, branch `feat/reschedule-booking`). Next to "Откажи", a confirmed
  booking has "Презакажи": a dialog with a calendar (today to 60 days ahead; the days the studio is closed on the
  "Работно време" page are greyed out) and the free times of the chosen day, from the bookings and Google Calendar
  (`/app/reschedule-slots`). The booking's own current time counts as free (its Google busy time is cut out, because
  FreeBusy gives no event ids). Saving re-checks the time, guards against a booking made at the same moment, keeps the
  booking's length, treatment, price and payment, and moves its Google event (same event; a new one if it was deleted).
  Optional e-mail (box unticked by default) to the client in their language with the old and new time and an optional message
  (`sendRescheduleNotice`). Tested on a copy of the local database with a fake Shopify (17/17) and the e-mail in MK and EN
  through the fake inbox. Tried in the real dashboard on 2026-12-21: the same Google event moved, the old time freed up,
  the e-mail arrived.
- [ ] 9.4 Accounts in the client's name: store ownership transferred at launch (developer stays a collaborator), store contact
  e-mail, Google Calendar, card payment merchant account, Google Business Profile.

#### Phase 10: Darko's new price list (started 2026-12-14, branch `feat/new-price-list`)

Darko sent a new price list (MK and EN images, kept outside the repo). Decided with the developer on 2026-12-14:
maderotherapy and body-wrap packages are Shop products; the home visit is booked by Viber / phone only; "Sports" massage
is renamed Deep Tissue (same handles `sports-*`, so old links work) and foot massage is dropped; Darko edits prices on a
new app page; the massage clips are silent previews on the cards, never paid content.

- [x] Treatments: 16 in 3 tabs (massage 7 + home visit, recovery 3, individual therapies 5), MK + EN, in
  `app/content/defaults.server.ts`. New metaobject fields: `preview` (video), `contact_only`; categories are now
  `massage` / `recovery` / `therapy`. Contact-only treatments are left out of booking (`serviceCatalog.server.ts`).
- [x] Packages (`app/content/packages.server.ts`): Maderotherapy partial body and full body, Body wrap, each with
  5 / 10 sessions; the gift voucher at the new massage prices. The first design's two sample packages are archived.
- [x] One-time store update (`app/services/catalogUpdate.server.ts`, version 2, kept as the app-data metafield
  `vigour.catalog_version`): runs on dashboard load, rewrites the 6 old treatments, creates the new ones, removes foot
  massage, updates the packages and sets the English again. It saves the version only when every step worked, so a
  failed step is tried again on the next load. A gift voucher Darko already changed is left alone.
  Tested against a fake Admin API (21/21: values, handles kept, clears, idempotent, fresh shop, English pending, errors).
- [x] App page "Третмани": prices, minutes and order in one table (saved to Shopify and copied to booking at once), clip
  upload per treatment (Shopify Files, MP4/MOV/WebM, up to 50 MB) and remove. Needs the new `write_files` scope.
- [x] Services cards: tabs Massage / Specialized treatments / Individual therapies; the clip loops silently while the card is
  on screen (not with reduced motion; the poster stays); the home visit card has a Viber button; the old "video" label is gone.
- [x] Pain map: neck → Neck & shoulders, feet → Relax full body (foot massage is gone); zone price ranges include the
  recovery treatment for neck and shoulders. Footer service links, hero line and trust strip ("од 600 ден.") updated.
- [ ] Run `shopify app dev`, approve `write_files`, open the dashboard once (runs the update), then check: the Третмани page,
  the services page in MK and EN, booking (15 treatments, no home visit), the shop page packages, the pain map.
- [x] Browser suites (outside the repo): `services-cards.mjs` updated for the new price list (2026-12-22).
- [ ] Darko: approve the card texts and package descriptions (drafts), send the clips and say which massage each is for.
- [ ] Still mention sports or foot massage (content in Shopify, change in admin): the 4 sample reviews, and the programs'
  studio notes ("+ 3 спортски масажи на грб"). Texts typed into block settings in the theme editor override the new defaults.
- Known: the hero's next-slot card uses the shortest treatment, now 25 min, so it can show a time a 60-min massage would not fit.

#### Phase 11: Cash only, no discounts (2026-12-21, branch `feat/cash-only-bookings`)

Decided with the developer on 2026-12-21: for now Darko takes cash only, so the 5% card discount, the PRVPAT first-visit
code and the "first treatment 10% cheaper" section are gone.

- [x] Booking form: no card/cash choice and no promo field; one line says payment is in cash at the studio. The summary and
  the receipt show the list price. The "5% off by card" notices on the form and under the services cards, and the card price
  on each service card, are gone (with the services block's "Show card discount bar" setting).
- [x] Server (`proxy.bookings.ts`): every booking is stored as `paymentMethod: "cash"` at the list price
  (`listPrice` = `totalPrice`). A payment choice or code sent by an older cached form is ignored.
  `app/services/bookingPayment.server.ts` is deleted. The appointment columns stay for older bookings (no migration).
- [x] Calendar event, e-mails and dashboard say "во готово во студиото" and show the amount; no card or PRVPAT lines.
- [x] Block `prvpat_offer` and `prvpat-offer.css` deleted, with the `offer.*` texts. Texts that mentioned card payment or 5%
  (hero, how it works, FAQ 2, footer) now say cash at the studio. mk.json 14.8 → 13.6 KB, Liquid 95.8 → 91.9 KB.
- Note: `shopify app dev` keeps a deleted block in the preview until it restarts (it then showed "Translation missing").
- Tested: type-check, lint, build, Theme Check (28 files), limits script; storefront pages have no discount text; a booking
  sent with "card" + PRVPAT was stored as cash at 1.300 ден., with the cash line in the Google event and the e-mail.

#### Phase 12: Treatments page, grouped by body area (2026-12-21, branch `feat/treatments-page`)

Decided on 2026-12-21: the home page shows only three treatments, and the full list lives on the services page
(`/pages/services`), grouped by part of the body instead of the category tabs.

- [x] Home page (`template.name == 'index'`, no theme edits): three cards, neck and shoulders, deep tissue full body and
  recovery partial body (block setting "Home page: treatments to show", handles), then "Види ги сите третмани" /
  "See all treatments" to `/pages/services` (or the "link to all treatments" setting), in the page's language.
- [x] Every other page: all treatments in four groups with headings, in order: neck & shoulders (2), back & legs
  (3), full body (5), individual therapies for any area (5); a treatment without a group (the home visit) comes last.
  Inside a group the "Order on the page" field still sorts. The category tabs and their texts are gone.
- [x] New treatment field "Body area" (`body_area`: neck / partial / full / any) in `shopify.app.toml`, set in the defaults
  and by the seeding. Catalog update **version 3** fills it for existing shops, only where it is empty, so the studio's
  own changes stay; after that Darko can move a treatment to another group in Content → Metaobjects.
- [x] The card set-up moved into `snippets/vigour-service-item.liquid`, so each group is its own closed `<div>`
  (Theme Check flagged the first version, which opened and closed groups in different branches).
- Tested: type-check, lint, build, Theme Check (29 files), limits script (Liquid 93.9 KB, mk.json 13.7 KB); a fake Admin
  API test of version 3 (15/15: empty fields set, the studio's own value kept, home visit and unknown treatments
  untouched, no rewrite of texts or prices, version saved only without errors, retry after a failure, fresh shop);
  on the dev store after restarting `shopify app dev` and opening the dashboard: home page 3 cards + the link (MK, EN),
  services page 2 / 3 / 5 / 5 + the home visit (MK, EN).
- [x] Area wording of the updated price list (same prices): "парцијална грб / нозе" / "partial back / legs" for the three
  partial treatments, and the other massage and recovery areas in lower case ("цело тело", "горен дел на грбот").
  The group heading is now "Грб и нозе" / "Back & legs". Catalog update **version 4** changes a variant, with its English,
  only where it still holds the version 2 text. Fake Admin API test 21/21 (versions 3 and 4); on the dev store after
  opening the dashboard: catalog version 4, the 8 variants new in MK and EN, the cards and the booking list show them.
  Not changed (not on the price list): the premium massages, the individual therapies, the home visit.
- [x] Browser suites (outside the repo): the services checks match the grouped page (2026-12-22).

#### Phase 13: Longer texts and FAQ in Shopify (2026-12-23, branch `feat/site-texts-metaobject`)

Shopify caps each locale file of a theme app extension at 15 KB, and Cyrillic letters take 2 bytes, so `mk.json` kept
filling up. The merchant can't edit those files either. The longer texts are now content in Shopify.

- [x] New type "Vigour site text" (`$app:site_text`): 17 texts (section introductions, the 4 steps, founder bio, pain map
  note, footer line). The handle says where a text is shown. An empty text hides its line; a deleted one comes back.
- [x] New type "Vigour FAQ" (`$app:faq`): the contact section's questions, sorted by "Order on the page". They can be added,
  removed and reordered; with no questions the FAQ box is hidden (the defaults come back on the next seeding).
- [x] Seeding on the dashboard load (`seedSiteTexts.server.ts`, defaults in `app/content/siteTexts.server.ts`): creates what is
  missing with its English and never changes an existing entry. Text typed into a block in the theme editor still wins.
- [x] Those 27 keys are gone from both locale files: mk.json 13.7 → 10.1 KB, en 10.2 → 7.5 KB; Liquid 93.9 → 95.0 KB.
  Buttons, form labels, headings and errors stay in the locale files.
- Release: these texts are empty on the storefront until the seeding has run, so open the dashboard right after deploying.
- Tested: type-check, lint, build, Theme Check (30 files), limits script, fake Admin API test 14/14; dev store in MK and EN;
  browser suites 471/471, with the new `site-texts` suite (77).
- [ ] Step 1 of "How it works" still says sports massage (now Deep Tissue): change it in Content → Metaobjects.

### B. Step 5 — Cleanup (do after the design phases; some items overlap Phases 3 and 4)
- `shopify.app.toml`: `application_url` / redirect URLs still `https://example.com` (CLI updates during dev; set real URL for prod).
- [x] Template leftovers (2026-12-09): `demo_info`, the example metaobject and the "Additional page" were already gone; the
  landing page at the app URL had the template's placeholder text (now the app name and the login form). Scopes are all
  used (products and publications for programs and packages, metaobjects, translations).
- Replace placeholder YouTube IDs `dQw4w9WgXcQ` in `video_reels.liquid` / `video-reels.js` with real Vigour videos; program
  exercise videos are set on the `$app:exercise` entries in Shopify (video_id, empty until Darko sends them).
- Storefront fallbacks: done. `hero-banner.js` (2.3) and `booking-form.js` (bug fixes below) no longer invent a time or a service; they show a message with Retry, Viber and phone.
- [x] Lint (2026-12-09): `npm run lint` is clean; the last two errors were empty `catch` blocks in `vigour-header.js`.
- [x] Repo root (2026-12-09): a project README replaces the template's; the template's `CHANGELOG.md` and
  `pnpm-workspace.yaml` are removed (the React Router pin is explained in the README). Dockerfile moved to Node 22
  (Node 20 is end of life).
- [x] Seed data is in one place: `app/content/` (defaults) and `app/services/seed*.server.ts`.
- Dependencies (`npm audit`, 2026-12-09: 57 warnings, 16 in production code): a separate upgrade PR. Vite 6 → 7 and
  `@shopify/shopify-app-react-router` 1.x → 3.x match Shopify's current template. React Router stays on 7.18.2 (see C).

### C. Later / ideas
- Reminder e-mail the day before a booking (needs a timed job, so after hosting is chosen).
- Days off on the hours page; pain-map zones in admin (the PainZone table exists but nothing seeds or edits it).
- Rate limiting on booking POST (proxy is signed, but a bot on the storefront can still spam).
- Upgrade path: React Router is pinned to 7.18.2 — don't bump to 7.18.3+ until the template fixes the action-origin issue
  (Shopify template issue #279). 7.18.5 has security fixes, so move as soon as the template does.

---

## Notes for whoever continues
- Times in DB are real UTC instants; always convert via `schedule.server.ts` (`studioTimeToUtc`, `studioToday`). Never build dates with `new Date("…Z")` from local slot strings.
- Storefront code must not send `shop`; the server gets it from the signed proxy request.
- Test pattern used: temporary `app/__*_test.ts` run with `npx tsx`, calling route `loader`/`action` directly with signed URLs. **Back up `prisma/dev.sqlite` first** and restore after.
- AI assistant and editor files (Shopify AI Toolkit skills, MCP configs, assistant instructions) are kept locally and git-ignored, not part of the repo. Install the toolkit per the [Shopify AI Toolkit docs](https://shopify.dev/docs/apps/build/ai-toolkit) if needed.
