# MarketNest

[**Shop the live marketplace**](https://marketnest-cyan.vercel.app/) · [Buyer orders](https://marketnest-cyan.vercel.app/#orders/demo) · [Seller center](https://marketnest-cyan.vercel.app/#seller/demo) · [Admin dashboard](https://marketnest-cyan.vercel.app/#admin/demo)

MarketNest lets buyers check out across multiple stores in one order. Each seller receives a separate shipment, tracks its progress and sees how discounts and commissions affect earnings.

[![MarketNest storefront with category navigation and daily deals](screenshots/storefront.png)](https://marketnest-cyan.vercel.app/)

## Explore the three roles

The public dashboards use read-only sample data. No sign-in is required. Select a screenshot to open its live demo.

| Buyer | Seller | Administrator |
| --- | --- | --- |
| [![Purchase history and delivery progress](screenshots/orders.png)](https://marketnest-cyan.vercel.app/#orders/demo) | [![Cedar and Co sales and earnings](screenshots/seller.png)](https://marketnest-cyan.vercel.app/#seller/demo) | [![Marketplace sales and commission report](screenshots/admin.png)](https://marketnest-cyan.vercel.app/#admin/demo) |
| Follow shipments by store and check order totals. | Inspect inventory, coupons and store earnings. | Review stores, customers and marketplace commissions. |

[View the mobile storefront](screenshots/mobile.png) · [Photography credits](PHOTOS.md)

## How checkout works

1. The server looks up current prices and groups the items by store. A seller coupon applies only to that store’s subtotal.
2. PostgreSQL reserves each variant in a serializable transaction. If any item runs out, the entire order rolls back.
3. Each shipment records its own total and commission. Sellers can update fulfillment independently, and buyers can review products after delivery.

For an interactive walkthrough, create a buyer account and add the Marigold lounge chair and Studio wireless headphones. Enter **CEDAR10** at checkout. The discount applies only to Cedar & Co. Use a fictional address and choose **Practice order**. Check My orders to see the split by store.

Practice orders persist and reduce inventory. No money moves. The initial migration set includes 24 products in eight categories. Sample shops have no usable login credentials.

## Architecture

Next.js App Router, React, TypeScript, Tailwind CSS and Recharts power the interface. Auth.js (NextAuth credentials) handles sessions. The API checks current roles and store ownership against PostgreSQL through Prisma.

- `src/lib/orders.ts` recalculates prices in integer cents, reserves stock and creates the order in a serializable transaction. A unique checkout key protects against duplicate submission.
- `src/lib/data.ts` scopes dashboards and selects the public catalog. The first release reads up to 300 listings, 100 buyer orders and 250 recent shipments. Reports reflect those shipments.
- `src/app/api/store` handles catalog, account and fulfillment operations. The bag and wishlist stay in browser storage on the device.
- `prisma/migrations` contains the schema and sample catalog. Apply migrations once per database with Prisma Migrate.

## Deploy from a browser

1. Upload the extracted project to a new GitHub repository. Keep `package.json`, `src`, `public` and `prisma` at the repository root. Never commit a populated `.env`.
2. Create a separate Neon PostgreSQL database. Singapore is close to the configured Vercel function region. Copy both connection strings.
3. Import the repository in Vercel using the Next.js preset. Add these production environment variables.

| Key | Value |
| --- | --- |
| DATABASE_URL | Pooled Neon URL with `-pooler` in the hostname |
| DIRECT_URL | Unpooled Neon URL for migrations |
| NEXTAUTH_URL | Exact production origin including https, without a trailing slash |
| NEXTAUTH_SECRET | Unique random secret generated with a password manager, at least 32 random bytes |

4. Set Install Command to `npm ci`. Override Build Command with the following for this production deployment.

```sh
DATABASE_URL="$DIRECT_URL" npx prisma migrate deploy && npm run build
```

5. Deploy. If the assigned domain differs from NEXTAUTH_URL, update the variable and redeploy. Open the production domain to test sign-in. Give preview builds their own database and secrets or disable them.

### Set up a shop

Register your own administrator account first and verify that you can sign in to it. Email ownership is not verified. In Neon SQL Editor, look up your exact account and grant access only to the confirmed ID.

```sql
SELECT id, email FROM "User" WHERE email = 'your-email@example.com' AND demo = false;
UPDATE "User" SET admin = true WHERE id = 'replace-with-confirmed-id' AND demo = false;
```

Refresh the app. In a separate browser profile, register a seller and choose **Sell on MarketNest**. Approve the application in Administration with the first account. Refresh Seller center to list a product. Use a second buyer account to order it and follow the shipment through delivery. Buyers can review delivered purchases.

## Optional services

Stripe Checkout uses test keys only. Configure STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET. Subscribe the test endpoint `https://your-domain/api/webhook` to `checkout.session.completed` and `checkout.session.expired`. A cancelled checkout holds stock until the expiry event arrives. Check webhook delivery if a reservation stays pending.

For seller uploads set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET on the server. Sellers can also use the included catalog photos.

This portfolio build uses USD and free delivery. It does not issue payouts, process refunds, calculate tax or dispatch physical shipments. Use fictional details throughout.

## Local development

Use Node.js 24 and Docker Compose. Copy `.env.example` to `.env`. Set POSTGRES_PASSWORD, NEXTAUTH_SECRET and DATABASE_URL for the local database, for example `postgresql://postgres:YOUR_PASSWORD@127.0.0.1:5432/marketnest`. URL-encode special characters in the password.

```sh
docker compose up -d
npm ci
npm run db:migrate
npx prisma generate
npm run dev
```

Open http://localhost:3000 after PostgreSQL and Next.js are ready.

## Tests

Use a disposable database. Tests create records and consume sample inventory. Set TEST_DATABASE_URL in .env to the same local connection with database name marketnest_test. Run these commands in a POSIX shell with TEST_DATABASE_URL also exported.

```sh
docker compose exec -T db createdb -U postgres marketnest_test
DATABASE_URL="$TEST_DATABASE_URL" npx prisma migrate deploy
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The database test races two buyers for one remaining unit. The browser tests exercise signup, role restrictions, a store-specific coupon, practice checkout and the three read-only previews.
