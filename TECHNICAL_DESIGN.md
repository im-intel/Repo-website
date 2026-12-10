# Bharath Enterprises — Technical Design

**Document type:** As-built technical design  
**Assessment date:** 2026-12-10  
**Scope:** Current repository implementation and documented Vercel/Supabase deployment

## 1. System overview

Bharath Enterprises is a single-page AC service catalog and booking-request application. The browser renders a static HTML document, performs catalog search and filtering locally, and sends booking submissions to a same-origin serverless function. The function validates the request and inserts a booking into Supabase PostgreSQL through the Supabase REST API.

The deployed application has no customer account system, booking-status UI, administrative UI, or public booking-read API. This document describes the implementation currently present in the repository; it does not imply that third-party accounts, production configuration, or operational controls have been verified.

## 2. Context and architecture

```mermaid
flowchart LR
    Visitor[Visitor browser]
    Static[Static site: index.html]
    Function[Vercel function: POST /api/bookings]
    Rest[Supabase REST API: /rest/v1/bookings]
    Database[(PostgreSQL: public.bookings)]
    Assets[Google Fonts and Unsplash images]

    Visitor --> Static
    Static -->|Local search, filters, modal| Visitor
    Static -->|HTTPS booking request| Function
    Function -->|HTTPS insert using server-side service role| Rest
    Rest --> Database
    Static -.-> Assets
```

### Trust boundaries

1. **Browser boundary:** HTML, styles, catalog data, form state, and public contact links are delivered to the visitor. No Supabase service-role credential belongs in this boundary.
2. **Function boundary:** `api/bookings.js` validates client input, selects canonical service metadata, and holds the Supabase credentials in server-side environment variables.
3. **Storage boundary:** Supabase PostgreSQL stores customer contact details and booking state. The browser has no direct database connection or read endpoint.
4. **External asset boundary:** Fonts and service/hero imagery are fetched from Google Fonts and Unsplash; page rendering depends on these external hosts for those assets.

## 3. Repository components

| Component | Responsibility |
|---|---|
| [`index.html`](index.html) | Static page markup, inline CSS, browser-side catalog data, search/filter rendering, booking modal, form validation, and API request |
| [`api/bookings.js`](api/bookings.js) | Vercel serverless booking endpoint, input validation, service/price allowlist, and Supabase REST insert |
| [`database/schema.sql`](database/schema.sql) | `public.bookings` table, constraints, index, row-level security, and table grants |
| [`DEPLOYMENT.md`](DEPLOYMENT.md) | Supabase/Vercel setup and deployment procedure |
| [`QA_DOCUMENTATION.md`](QA_DOCUMENTATION.md) | Existing quality and test guidance; some catalog details are stale relative to current source |
| [`.vscode/launch.json`](.vscode/launch.json) | Local browser launch configuration; not part of deployed application behavior |
| [`.gitignore`](.gitignore) | Excludes Vercel local state, `.vs/`, and environment files |

The repository contains no package manifest, frontend build pipeline, automated test suite, or CI workflow. The browser application is authored and served directly from `index.html`; there is no client-side framework or bundling step.

## 4. Runtime components

### 4.1 Browser application

- The page is a single HTML document with inline responsive CSS and JavaScript.
- The frontend defines **11 service cards** in a JavaScript array.
- Filtering is client-side by category (`cleaning`, `repair`, `installation`, `gas`); text search matches service name, description, and category.
- Selecting a card opens a modal. The browser applies required-field checks and sends JSON to `/api/bookings`.
- Contact email and telephone are rendered as `mailto:` and `tel:` links. Their current values are placeholders and must be replaced before production use.
- Responsive layout rules are defined at `880px` and `640px`; reduced-motion preferences are also handled.
- Fonts and images load from external providers. There is no local asset fallback beyond normal browser behavior if those providers are unavailable.
- A trailing `//testing code line` after the closing document tags is rendered as visible text at the end of the page.

### 4.2 Booking function

Vercel maps `api/bookings.js` to the same-origin route `POST /api/bookings`. The handler uses the platform-provided `req`/`res` interface and the runtime's `fetch`; no application package dependencies are declared.

The function:

1. Sets `Cache-Control: no-store`.
2. Rejects non-POST methods and advertises `Allow: POST`.
3. If an `Origin` header is present, compares its host with the request `Host`. An absent `Origin` is allowed; this check is not authentication.
4. Rejects a declared `Content-Length` greater than 4096 bytes.
5. Accepts a JSON object, validates its fields, and resolves `serviceId` against a server-side allowlist.
6. Ignores client-supplied service name and price; those values come from the server-side service map.
7. Inserts the canonical service and customer fields into Supabase PostgREST using `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
8. Returns a JSON message and status code; no booking record is returned to the browser.

### 4.3 Database

The schema creates `public.bookings` with:

| Column | Type / default | Constraints and purpose |
|---|---|---|
| `id` | `uuid`, `gen_random_uuid()` | Primary key |
| `service_id` | `text` | Required service identifier |
| `service_name` | `text` | Required server-resolved display name |
| `visit_price` | `integer` | Required, non-negative visit charge |
| `customer_name` | `text` | Required, 2–100 characters |
| `customer_contact` | `text` | Required, 5–120 characters |
| `consented_at` | `timestamptz`, `now()` | Consent timestamp default |
| `status` | `text`, `new` | Restricted to `new`, `contacted`, `completed`, or `cancelled` |
| `created_at` | `timestamptz`, `now()` | Insert timestamp |

The schema adds a descending index on `created_at`, enables row-level security, revokes all table privileges from `anon` and `authenticated`, and grants `INSERT` to `service_role`. There is no foreign key or database constraint tying `service_id` to a canonical service table.

## 5. Data and request flows

### 5.1 Catalog browsing

1. The browser loads `index.html`.
2. `renderServices()` filters the in-memory service array and creates service-card markup.
3. Search input and category buttons update the rendered list; no server or database request is made.

### 5.2 Booking submission

```mermaid
sequenceDiagram
    actor Visitor
    participant UI as Browser UI
    participant API as Vercel /api/bookings
    participant REST as Supabase REST
    participant DB as PostgreSQL

    Visitor->>UI: Select service and submit form
    UI->>UI: Required-field checks
    UI->>API: POST JSON (serviceId, name, contact, consent)
    API->>API: Validate request and resolve service/price
    API->>REST: POST /rest/v1/bookings with service-role credential
    REST->>DB: INSERT booking
    DB-->>REST: Insert result
    REST-->>API: HTTP result
    API-->>UI: 201 or error JSON { message }
    UI-->>Visitor: Status message
```

The request body contract is:

```json
{
  "serviceId": "ac-diagnosis",
  "name": "Example Customer",
  "contact": "customer@example.com",
  "consent": true
}
```

The persisted fields are `service_id`, `service_name`, `visit_price`, `customer_name`, and `customer_contact`. Consent and creation timestamps and the initial booking status are supplied by database defaults. The function returns `201` after a successful insert; it does not expose the generated record ID.

## 6. API contract and validation

| Condition | HTTP status | Result |
|---|---:|---|
| Method other than POST | 405 | JSON message; `Allow: POST` |
| Present, malformed, or mismatched `Origin` | 403 | Request rejected |
| Declared body length over 4096 bytes | 413 | Request rejected |
| Malformed/non-object body, unsupported service, missing consent, or invalid field lengths | 400 | Validation message |
| Missing or invalid Supabase configuration | 503 | Booking storage unavailable |
| Supabase network failure or non-success response | 502 | Booking persistence failed |
| Successful insert | 201 | Confirmation message |

Current validation rules:

- `serviceId` must match a server-side service entry.
- `consent` must be boolean `true`.
- `name` must be a string of 2–100 characters.
- `contact` must be a string of 5–120 characters.
- Name and contact reject ASCII control characters.
- The contact field is not parsed as either a valid email address or telephone number.

The size check relies on the incoming `Content-Length` header; the implementation does not independently measure the serialized body after parsing. There is no idempotency key, retry policy, rate limiting, or bot protection in the repository implementation.

## 7. Catalog consistency

The UI and API each contain their own service definitions. The frontend currently has 11 entries; the API currently accepts 9:

- Accepted by the API: `ac-diagnosis`, `split-ac-cleaning`, `water-leak-repair`, `ac-installation`, `ac-uninstallation`, `gas-cooling-inspection`, `window-ac-servicing`, `truck-ac-servicing`, and `ac-startup-repair`.
- Displayed in the UI but rejected by the API: `mobile-ac-assistance` and `on-call-ac-assistance`.

Consequently, a visitor can open and submit the booking form for either unsupported UI service, but the API responds with `400`. `QA_DOCUMENTATION.md` also has a stale catalog count/list and should be synchronized after the service contract is reconciled. A single canonical catalog or a contract-level test is needed to prevent further drift.

## 8. Security, privacy, and failure handling

### Implemented controls

- Supabase service-role access is used only by the server-side function through environment variables.
- The function allowlists services and derives name/price from that allowlist rather than trusting browser-supplied prices.
- Request fields and required consent are validated in the function; database constraints provide a second validation layer for stored lengths, price, and status.
- The database enables RLS and removes table access from `anon` and `authenticated`.
- The function response is marked `no-store`.
- Error logs identify configuration or upstream failures without logging submitted customer values.

### Limitations and data handling

- The `Origin` comparison is an additional request filter, not an identity or authorization mechanism; requests without `Origin` are permitted.
- The source does not configure rate limiting, abuse detection, or idempotent submission handling.
- Customer name and contact are stored directly in database columns. No application-level encryption, retention schedule, deletion workflow, or privacy-notice page is implemented in this repository.
- Consent is represented by a boolean request field and a database timestamp; no notice version or consent text is stored with the booking.
- No public booking-read endpoint or business-facing administration UI is present.
- Placeholder business email and phone values remain in `index.html`.
- Supabase service-role credentials must be configured in Vercel and must not be added to client code or source control.

### Failure propagation

- Client-side required checks prevent ordinary incomplete form submission but do not replace API validation.
- The function returns `503` for unavailable/malformed storage configuration and `502` for upstream network or rejection errors.
- The browser displays the returned message and re-enables the submit button on failure. It does not retry automatically.
- No structured application metrics, alerting, tracing, or dead-letter mechanism is defined in the repository.

## 9. Deployment and configuration

The documented deployment target is Vercel for the static page and serverless route, with Supabase for PostgreSQL and the REST interface. Apply [`database/schema.sql`](database/schema.sql) before enabling bookings. Configure these Vercel environment variables for each required environment:

| Variable | Required value | Exposure |
|---|---|---|
| `SUPABASE_URL` | Supabase project URL | Server-side function |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role API key | Server-side secret only |

The documented workflow uses the Vercel CLI to deploy the repository and then configures the environment variables in project settings. A new deployment is required after environment changes. The implementation has no checked-in Vercel configuration or runtime-version pin.

See [`DEPLOYMENT.md`](DEPLOYMENT.md) for the operator procedure and pre-launch checks.

## 10. Screenshots

The following captures are from the repository's current `index.html`, rendered locally in Microsoft Edge on 2026-12-10. They show UI state only; they do not demonstrate a successful database booking.

### Desktop page overview — 1440 × 1400

![Desktop page overview](screenshots/homepage-desktop.png)

### Narrow responsive layout — 550 × 932

The viewport width is below the page's 640px responsive breakpoint.

![Narrow responsive layout](screenshots/homepage-mobile.png)

## 11. Engineering follow-ups

Priority order based on current implementation risks:

1. Remove the trailing test marker that is currently rendered as page content.
2. Reconcile the UI/API service catalogs and keep the QA catalog in sync; reject or hide services that cannot be booked.
3. Replace placeholder email and telephone values before production release.
4. Add rate limiting or bot protection at the deployment boundary and define duplicate-submission behavior.
5. Approve a privacy notice, consent wording/versioning, and customer-data retention/deletion process.
6. Add automated tests for API validation, catalog parity, and booking persistence behavior; run them in CI.
7. Define observability and alerting for function failures and Supabase insert errors.
