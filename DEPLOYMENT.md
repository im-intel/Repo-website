# Publish Bharath Enterprises

The site is a static page with a Vercel serverless booking endpoint and a Supabase PostgreSQL database. Visitors can search the service list without signing in. Booking requests are stored in the private `bookings` table; customer details are not part of public search.

## 1. Create the database

1. Create a Supabase project. Choose a region near Hyderabad if available.
2. In the Supabase SQL Editor, run the contents of [`database/schema.sql`](./database/schema.sql).
3. In Supabase project settings, copy the project URL and the `service_role` API key. Treat the `service_role` key like a password; do not put it in `index.html`, commit it, or share it.

## 2. Deploy the website

1. Install Node.js if it is not already installed, then open a terminal in this project folder.
2. Run `npx vercel login`, follow the sign-in prompt, then run `npx vercel` and follow the prompts to create and deploy the project.
3. Vercel will print a public `https://...vercel.app` URL. The `api/bookings.js` endpoint is deployed with the page.
4. In the Vercel project settings, add these environment variables for Production (and Preview/Development if needed):
   - `SUPABASE_URL`: the Supabase project URL.
   - `SUPABASE_SERVICE_ROLE_KEY`: the Supabase `service_role` API key.
5. Redeploy after adding or changing environment variables.

## 3. Check bookings

Open the public URL and search the service list; searching does not require an account. Submit a test booking, then check **Supabase → Table Editor → bookings**. Only the business should access this table through its Supabase account. The public website has no endpoint for searching customer bookings.

Before sharing the site, replace the example email and phone values in `index.html` with the business's real contact details. Configure request rate limiting or bot protection in Vercel before accepting public submissions, and provide an appropriate privacy notice for collecting customer contact information.
