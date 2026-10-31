# Haazri

School attendance for Indian schools. Teachers mark a class in a few taps, parents see absences, and the principal sees a school-wide report.

Stack: Next.js (web app, installable on a phone), Supabase (login, Postgres database, access rules). Both have free tiers that cover a pilot with a few schools.

## Roles

| Role | Signs up how | Can do |
|---|---|---|
| Principal (admin) | Creates the school on the sign-up page | Set up classes, add teachers, import students from CSV, view reports |
| Teacher | Principal adds their email under Setup, then the teacher signs up with that email | Mark and submit attendance for their own classes (today and the past 6 days) |
| Parent | Signs up with the parent email that is on their child's student record | See only their own child's attendance |

Every table row belongs to one school, and the database itself (row-level security) refuses to show one school's data to another.

## Set up (about 20 minutes)

1. **Create a Supabase project** at supabase.com (free plan).
2. **Create the tables.** Supabase dashboard, SQL Editor, New query. Paste all of `supabase/schema.sql` and press Run.
3. **Turn off email confirmation for the pilot** (optional, easier for testing): Authentication, Sign In / Providers, Email, switch off "Confirm email". Turn it back on before real use.
4. **Copy your keys.** Project Settings, API. Copy `.env.example` to `.env.local` and fill in the Project URL and the anon (publishable) key. Never use the `service_role` key in this app.
5. **Run it.**
   ```
   npm install
   npm run dev
   ```
   Open http://localhost:3000, choose the principal sign-up, and create your school.
6. **Add data.** In Setup, add classes and a teacher, then import `public/students-sample.csv` (or your own file in the same format).

## Deploy for free

1. Push this folder to a GitHub repository.
2. Import it at vercel.com and add the same two environment variables from `.env.local`.
3. In Supabase, Authentication, URL Configuration, set the Site URL to your Vercel address.

Parents and teachers can then open the address on their phone and use "Add to Home screen".

## Tests

The access rules (who can see or change what) are tested against a throwaway local Postgres:

```
PGHOST=localhost PGUSER=postgres npm run test:db
```

The test creates and drops a database called `haazri_test`, so it never touches your data.

## What is not built yet

- **Parent alerts by WhatsApp or SMS.** Parents see absences when they open the app. Push messages need WhatsApp Cloud API or DLT-registered SMS, which take approval and cost money per message. Add them once a school is paying.
- **Excel and PDF export.** Reports show on screen.
- **Offline marking.** A teacher with no signal cannot submit.
- **Privacy policy and parental consent screen.** Required under the DPDP Act before real student data goes in.
- **Free plan limit.** Supabase pauses free projects after a week of no use. Fine for a pilot, not for a paying school.
