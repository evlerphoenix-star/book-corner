# Book Corner repository operating guide

## Project

- Book Corner is a digital bookstore for Michelle’s books.
- Production domain: newbooks.co.za.
- Primary stack: Next.js App Router, TypeScript, Tailwind CSS, Supabase PostgreSQL/Auth/Storage, Vercel, Embla Carousel, and ntfy.sh.
- Public customers do not create accounts.
- Payments initially use manual FNB EFT.
- Orders are reconciled and books delivered manually.
- Invoices and receipts remain manual.

## Engineering

- Prefer FOSS and low recurring costs.
- Use Supabase/PostgreSQL as the production data layer.
- Treat Prisma/SQLite as legacy until a later controlled removal task.
- Never trust prices or order totals supplied by the browser.
- Validate prices, totals, orders, and administrator permissions server-side.
- Keep paid book files private.
- Public cover images may be public.
- Use Supabase Row Level Security.
- Preserve accessibility, responsive design, and reduced-motion support.

## Security

- Never expose service-role keys, private storage paths, ntfy tokens, database passwords, or real banking credentials.
- Never commit real .env files.
- NEXT_PUBLIC variables must contain only browser-safe values.
- Never print secret values in reports, logs, or generated files.

## Workflow

- Inspect existing code before replacing it.
- Preserve working code where practical.
- Do not delete files without explicit approval.
- Prefer complete, testable implementation batches.
- Run relevant type-check, lint, and build checks before claiming completion.
- State clearly when a check was not run or failed.
- Final reports must list files changed, commands run, results, and genuine blockers.
