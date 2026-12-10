# QA Project Documentation

## Summary

Bharath Enterprises is a single-page AC service website for Hyderabad customers. The project allows users to browse and search the AC service catalog, filter by service type, and submit a booking request. Submitted requests are sent to `POST /api/bookings` and stored in Supabase's private `bookings` table.

The QA scope covers responsive UI behavior, service filtering and search, booking form validation, API security and error handling, database records, deployment configuration, accessibility, and external assets.

## Product Scope

- Static responsive website served from `index.html`
- AC services, prices, descriptions, filters, and search
- Booking modal with name, contact, and consent fields
- Serverless booking endpoint at `api/bookings.js`
- Supabase PostgreSQL storage using `database/schema.sql`
- Email and telephone contact actions

## Architecture

```text
Browser
  -> index.html
  -> POST /api/bookings
  -> Supabase REST API
  -> public.bookings table
```

The Supabase `service_role` key is server-side configuration only. It must never be placed in `index.html`, browser JavaScript, source control, or public Vercel output.

## Environment and Prerequisites

- Node.js for Vercel tooling
- A Vercel deployment
- A Supabase project
- `SUPABASE_URL` configured in Vercel
- `SUPABASE_SERVICE_ROLE_KEY` configured in Vercel
- Database schema applied from `database/schema.sql`
- Browser access to the deployed URL
- Supabase table access for authorized QA staff

Use separate test and production credentials, data, and environments where possible.

## Service and Price Catalog

| Service ID | Name | Category | Visit price |
|---|---|---|---:|
| `ac-diagnosis` | AC check-up & diagnosis | repair | INR 299 |
| `split-ac-cleaning` | Split AC deep cleaning | cleaning | INR 499 |
| `water-leak-repair` | AC water-leak repair | repair | INR 349 |
| `ac-installation` | AC installation visit | installation | INR 699 |
| `ac-uninstallation` | AC uninstallation visit | installation | INR 399 |
| `gas-cooling-inspection` | Gas & cooling inspection | gas | INR 399 |
| `window-ac-servicing` | Window AC servicing | cleaning | INR 449 |
| `ac-startup-repair` | AC not turning on? | repair | INR 299 |

The UI also renders these services, but the API does not contain matching entries. Both are known failing paths until fixed:

- `mobile-ac-assistance` / Mobile AC assistance / repair / INR 349
- `on-call-ac-assistance` / On-call AC assistance / repair / INR 199

## Booking Data Contract

The browser sends:

```json
{
  "serviceId": "ac-diagnosis",
  "name": "QA Test Customer",
  "contact": "qa@example.com",
  "consent": true
}
```

The API stores:

- `service_id`
- `service_name`
- `visit_price`
- `customer_name`
- `customer_contact`
- `consented_at`
- `status`
- `created_at`

Allowed booking statuses are `new`, `contacted`, `completed`, and `cancelled`.

## Validation Rules

| Field | Expected rule |
|---|---|
| HTTP method | POST only; other methods return 405 |
| Service ID | Must be one of the API's supported IDs |
| Consent | Must be boolean `true` |
| Name | String, 2-100 characters, no control characters |
| Contact | String, 5-120 characters, no control characters; UI does not distinguish valid email and phone syntax |
| Request body | JSON object, not array or primitive |
| Request size | More than 4096 bytes is rejected |
| Origin | Cross-origin requests whose host differs from the request host are rejected |

The API does not validate that contact is specifically an email address or phone number. QA should cover both formats, but document this as intended current behavior unless a separate format requirement is approved.

## UI Test Cases

### Page and navigation

- Page loads without console errors.
- Header, hero, services, promise, contact, and footer sections display correctly.
- Navigation links scroll to `#services`, `#why-us`, and `#contact`.
- Brand and service links behave without unexpected navigation.
- External Google Fonts and Unsplash images load or degrade gracefully when unavailable.
- Layout has no horizontal overflow at desktop, tablet, and mobile widths.
- Text and controls do not overlap or clip.
- Reduced-motion browser settings do not introduce distracting motion.

### Search and filters

- Selecting **All services** shows the full catalog.
- Each category filter shows only matching categories.
- Search is case-insensitive and matches names, descriptions, and categories.
- Search and category filters combine correctly.
- Leading and trailing spaces do not prevent a match.
- A no-match search shows the empty-state message.
- Clearing search restores matching filtered results.
- Filter `aria-pressed` state updates after selection.
- The service result region updates accessibly through `aria-live="polite"`.

### Booking modal

- Clicking **Book a visit** opens the modal and preselects the correct service.
- Name and contact fields receive appropriate focus handling.
- Close button closes the modal.
- Clicking the backdrop closes the modal.
- Escape closes the modal.
- Closing restores focus to the previously selected button.
- Reopening resets fields and restores the submit button.
- Required name, contact, and consent fields prevent submission when empty.
- The modal remains usable on short mobile viewports and scrolls if needed.

### Successful booking

1. Open a supported service.
2. Enter a 2-100 character name.
3. Enter an email or mobile number between 5 and 120 characters.
4. Select consent.
5. Submit once.

Expected:

- Submit becomes disabled while the request is pending.
- `201` response produces the success status message.
- Submit text changes to **Request saved**.
- Supabase contains exactly one record with matching service, name, contact, and price.
- `consented_at` is populated.
- Status defaults to `new`.

## API Test Cases

| Scenario | Expected status | Expected behavior |
|---|---:|---|
| GET `/api/bookings` | 405 | POST-only response with `Allow: POST` |
| POST supported service | 201 | Booking saved and success message returned |
| Unsupported or missing service ID | 400 | Valid-service error |
| Consent missing or false | 400 | Consent error |
| Name shorter than 2 or longer than 100 characters | 400 | Name-length error |
| Name containing control characters | 400 | Name validation error |
| Contact shorter than 5 or longer than 120 characters | 400 | Contact validation error |
| Contact containing control characters | 400 | Contact validation error |
| Empty, array, primitive, or malformed body | 400 | Valid booking request error |
| Cross-origin request host mismatch | 403 | Request rejected |
| Body over 4096 bytes | 413 | Request too large |
| Missing Supabase configuration | 503 | Booking not configured message |
| Invalid `SUPABASE_URL` | 503 | Booking not configured message |
| Supabase unreachable | 502 | Could not save message |
| Supabase rejects storage request | 502 | Could not save message |
| Mobile/on-call UI services | 400 | Current API rejection; must be resolved before release |

### API security checks

- Supabase service-role key is absent from network responses, HTML, and browser storage.
- An anonymous browser cannot read or modify bookings through public table permissions.
- Direct access to `/api/bookings` is not cached.
- Origin validation is not bypassed by malformed `Origin` headers.
- Very large or malformed requests are rejected without storing data.
- Logs do not expose customer contact details or the service-role key.

## Database Test Cases

Verify after applying `database/schema.sql`:

- `public.bookings` exists.
- `id` is a generated UUID.
- Required text fields reject null values.
- `visit_price` rejects negative values.
- Name length constraints reject values outside 2-100 characters.
- Contact length constraints reject values outside 5-120 characters.
- Status rejects values outside the documented four statuses.
- Default status is `new`.
- Default consent and creation timestamps are populated.
- `bookings_created_at_idx` exists.
- Row Level Security is enabled.
- `anon` and `authenticated` roles have no table privileges.
- `service_role` can insert records.
- Customer records are available only to authorized business/Supabase users.

Use a synthetic test customer and delete test records after verification.

## Accessibility

- Page can be operated by keyboard alone.
- Visible focus indicators remain present on controls and inputs.
- Modal exposes `role="dialog"`, `aria-modal="true"`, and `aria-labelledby="modal-title"`.
- Modal opening and closing state is reflected by `aria-hidden`.
- Form fields are discoverable through labels or accessible names.
- Status messages are announced with `role="status"` and `aria-live="polite"`.
- Icon-only close control has an accessible name.
- Filter buttons expose and update `aria-pressed`.
- Images have descriptive alternative text.
- Color contrast meets at least WCAG 2.1 AA in normal and hover states.
- The page works at 200% browser zoom.

## Responsive and Browser Matrix

Minimum test matrix:

- Desktop Chromium, latest two versions
- Desktop Firefox, latest two versions
- Desktop Safari, latest two versions
- Mobile Chromium on Android, latest version
- Mobile Safari on iOS, latest version

Viewport checks:

- 320px mobile
- 375px mobile
- 768px tablet
- 1024px tablet/desktop
- 1440px desktop
- 1920px desktop

Confirm no layout shifts, clipped text, unusable form controls, or hidden navigation.

## Deployment and Configuration Checks

Follow `DEPLOYMENT.md` and verify:

- Supabase schema is applied before testing bookings.
- `SUPABASE_URL` is set for the target Vercel environment.
- `SUPABASE_SERVICE_ROLE_KEY` is set for the target Vercel environment.
- Preview and production deployments are redeployed after environment changes.
- Production contact email and telephone values replace demo values in `index.html`.
- `/api/bookings` is deployed and reachable.
- Static page and API use the same HTTPS origin.
- `Cache-Control` is `no-store` for booking responses.
- No secrets appear in source, browser network data, or public logs.
- Rate limiting or bot protection is configured before public launch.
- A privacy notice and contact-data retention policy are approved before collection.

## Known Risks and Release Blockers

1. The UI defines ten service cards, but `api/bookings.js` accepts only eight IDs. Mobile and on-call booking submissions return 400 and must be fixed or removed before release.
2. Demo contact details are shown: `hello@bharathenterprises.example` and `+91 00000 00000`. Both are placeholders and are release blockers.
3. The UI's contact field accepts free text; it does not verify whether the value is a real email or telephone number.
4. No rate limiting or bot protection is documented in the project implementation.
5. No automated test suite or CI configuration is present in the workspace.
6. No privacy notice or retention/deletion process is included.

## Regression Smoke Test

Run this set for each deployment:

1. Open the deployed URL.
2. Verify the page and all primary sections render.
3. Search for `cleaning`; verify matching services.
4. Apply **Cleaning** and verify split/window AC services.
5. Open a supported service and submit a synthetic valid booking.
6. Confirm one matching row in Supabase.
7. Submit each invalid field case listed in the API table.
8. Test unsupported mobile/on-call service and record the known failure.
9. Test email and telephone links.
10. Test desktop and mobile layouts.
11. Confirm no secrets or customer data appear in browser console or public response content.

## Defect Report Template

Include:

- Defect title
- Environment and deployment URL
- Browser and device
- Date and time
- Precondition and test account, if applicable
- Steps to reproduce
- Expected result
- Actual result
- HTTP status and API response, if applicable
- Supabase record ID or absence, if applicable
- Screenshot or screen recording
- Console/network evidence
- Severity and suggested priority
- Whether personal or test customer data is involved

## Entry and Exit Criteria

### Entry criteria

- Target deployment is available.
- Database schema is applied.
- Environment variables are configured.
- Real contact details are provided for testing.
- Test data and cleanup process are agreed.

### Exit criteria

- All critical and high-priority defects are resolved or formally accepted.
- Booking happy path passes for every released service.
- Validation and security cases pass.
- Database constraints and RLS pass.
- Placeholder contact details are removed.
- Responsive and accessibility smoke tests pass.
- Deployment configuration and secret handling pass review.

## Primary References

- Website: `index.html`
- Booking endpoint: `api/bookings.js`
- Database schema: `database/schema.sql`
- Deployment guide: `DEPLOYMENT.md`
