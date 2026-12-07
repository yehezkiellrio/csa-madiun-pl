# CSA Madiun sales pricelist · Phase 1

Next.js 16 App Router, TypeScript, Tailwind CSS 4 and Supabase. The only application route in this release is GET /api/health. The proxy protects the future /admin route tree. Tailwind's PostCSS plugin is configured for the first UI phase.

## Source tree

```text
csa-pricelist/
├── .github/workflows/keep-alive.yml
├── .gitignore
├── app/api/health/route.ts
├── lib/
│   ├── pricing.ts
│   ├── types.ts
│   └── supabase/
│       ├── client.ts
│       ├── config.ts
│       └── server.ts
├── supabase/
│   ├── schema.sql
│   └── register-admin.sql
├── tests/pricing.test.ts
├── package.json
├── package-lock.json
├── postcss.config.mjs
├── proxy.ts
├── tsconfig.json
└── README.md
```

## Start a fresh project

1. In a new Supabase project, enable the Data API for the public schema. Run `supabase/schema.sql` once in SQL Editor. The migration is transactional and assumes the standard Supabase Auth, Storage, and database roles.
2. Enable email/password authentication. Disable new signups and anonymous sign-ins. In Authentication → Users, create the single admin with a password and confirm the email. Run `supabase/register-admin.sql` in SQL Editor. It requires exactly one Auth user. Later users receive public catalog access only. A deleted admin loses write access automatically.
3. In the project's Connect dialog copy the Project URL and publishable key. In the repository root set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in .env.local to those values. Set both in the hosting build and runtime environments. No service-role key is used.
4. With Node 24, run these commands in the extracted project root.

```sh
npm ci
npm test
npm run typecheck
npm run build
npm start
```

Visit http://localhost:3000/api/health. A healthy response is HTTP 200 with `{"ok":true}`, including when the catalog is empty. A configuration error, query failure or timeout returns HTTP 503. For local development use `npm run dev`.

5. For deployment, import the repository using Vercel's Next.js preset and Node 24. An internal commercial sales deployment requires a Vercel plan permitting commercial use. Vercel Hobby is limited to personal or non-commercial use. See https://vercel.com/legal/terms.
6. Set the GitHub Actions repository **variable** HEALTH_URL to the complete public HTTPS address of the deployed /api/health endpoint. Enable Actions, put the workflow on the default branch, and run it once with Run workflow. The daily 03:17 UTC schedule checks the UTC day modulo four, so month boundaries preserve the four-day interval. A probe makes an uncached, read-only database query, retries transient failures, and checks the JSON response. Scheduled execution and uninterrupted availability are best effort. Supabase evaluates low database activity over seven days. See https://supabase.com/docs/guides/platform/free-project-pausing.

## Workbook contract

| Sheet | Table | Upsert key |
| --- | --- | --- |
| BRAND_PROMO_SUMMARY | promo_summaries | promo_code |
| PRODUCTS | products | sku_code |
| PRICE_TIERS | price_tiers | sku_code, tier_order |

Keep SKU and reporting codes as text, including leading zeroes. Trim cell text and convert blank optional cells to SQL NULL. Store dates as ISO calendar dates. PRODUCTS precedes PRICE_TIERS because tiers reference the product SKU. Slash-delimited aliases remain searchable in their original field. Catalog filters use equality indexes. For substring search use an active-products query with OR across the four indexed ILIKE predicates on sku_code, sku_alias, product_name and brand. Three or more search characters generally give PostgreSQL more trigrams to use. Include is_active = true even for admin catalog previews.

The public catalog includes reporting fields on active rows. Reference transaction items require last_trx_date. Price tiers require an active parent for public visibility. Summary validity is inclusive on both dates in Asia/Jakarta. Expired product offers fall back to regular pricing while the underlying product stays visible. Sync logs and inactive rows are accessible only to the designated admin through the app. The public product-images bucket accepts JPEG, PNG and WebP uploads up to 5 MiB per file. Public image URLs remain readable while the objects exist.

## Quote rules

- All monetary inputs are IDR per product.unit. A conversion factor counts base units per pack. For Rp79,500/m2 and 1.44 m2/Dus, the result is Rp114,480/Dus.
- Regular and promo discount formulas each start from base_pricelist. At Rp100,000, 45+10+3.5 gives Rp47,767.50. A valid flat promo price takes precedence over its formula, including a zero price. Blank or null regular formulas mean zero discount. Invalid components raise RangeError.
- Money is rounded half up to two decimal places at each returned amount. Pack pricing uses the unrounded unit result. Effective discount compares the effective unit price with the base and is null for a zero base.
- A null promo end date is open-ended. Bonus-only offers keep regular nett. The quote returns current minimum-order and bonus terms with the price. Consumers must display those terms. Free-text order quantities and segment labels require sales confirmation. The helper never silently picks a tier or assumes an order qualifies.
- For server components use the read-only server client. For future sign-in actions or route handlers, use createClient('writable') and make session-bearing responses private and uncached. Place the sign-in entry point outside /admin. Database and storage policies enforce authorization independently of the route proxy.
