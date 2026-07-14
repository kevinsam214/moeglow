This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Supabase backend setup

Authentication and the user profile store are backed by Supabase.

1. **Environment variables** — copy the template and fill in your project values
   (Dashboard → Project Settings → Data API / API Keys):

   ```bash
   cp .env.local.example .env.local
   # NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co   (no trailing slash)
   # NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon / publishable key>       (never the service_role key)
   ```

   `NEXT_PUBLIC_*` vars are read at dev-server startup — **restart `next dev` after editing.**

2. **Database schema** — run `supabase/migrations/0001_create_users_table.sql` in the
   Supabase SQL Editor. It creates the `public.users` profile table (`id`, `email`,
   `username`, `created_at`), enables RLS, and installs the `on_auth_user_created`
   trigger that auto-populates a profile row from signup metadata.

3. **Auth flow** — email/password signup is client-side (`lib/supabase/client.ts`);
   with email confirmation enabled, new users must click the emailed link before they
   have a session. `proxy.ts` (Next.js 16's renamed middleware) refreshes the session
   on every request and guards `/studio`; the page also re-checks auth server-side.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
