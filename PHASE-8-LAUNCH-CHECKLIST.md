# Book Corner — Phase 8 Production Launch Checklist

## 1. Safety position

- Keep the Phase 7 snapshot untouched.
- Do not delete the local project, archived installers, Supabase data, or uploaded book files.
- Do not paste Supabase secret keys into chat, Git, screenshots, source files, or browser-visible variables.
- The server secret belongs only in `SUPABASE_SERVICE_ROLE_KEY`.

## 2. Local pre-deployment check

From the project folder, run:

```powershell
.\PRE-DEPLOY-BOOK-CORNER.ps1
```

This confirms that required variables exist without displaying their values, verifies that `.env.local` is ignored, scans tracked files for likely secret values, and runs TypeScript, lint and the production build.

## 3. Vercel project

Import the existing Book Corner Git repository into Vercel.

Recommended settings:

- Framework preset: Next.js
- Production branch: the current Book Corner production branch
- Root directory: repository root, where `package.json` is located
- Node.js: 22.x
- Build command: `next build`

Create a Preview deployment first. Do not connect the public domain until the Preview deployment passes the storefront, admin and order smoke tests.

## 4. Vercel environment variables

Add the variables below in **Project Settings → Environment Variables**. Add secrets by copying them directly from the secure source; never place them in a document or screenshot.

Required:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_STORE_NAME` = `Book Corner`
- `NEXT_PUBLIC_STORE_DOMAIN` = `newbooks.co.za` for Production
- `NEXT_PUBLIC_CONTACT_EMAIL`
- `NEXT_PUBLIC_CONTACT_WHATSAPP`

EFT order details, when used:

- `NEXT_PUBLIC_EFT_BANK_NAME`
- `NEXT_PUBLIC_EFT_ACCOUNT_NAME`
- `NEXT_PUBLIC_EFT_ACCOUNT_NUMBER`
- `NEXT_PUBLIC_EFT_BRANCH_CODE`
- `NEXT_PUBLIC_EFT_ACCOUNT_TYPE`

Optional order alerts:

- `NTFY_TOPIC`
- `NTFY_TOKEN`

After adding or changing variables, redeploy. Vercel deployments do not retroactively receive newly added variable values.

## 5. Supabase production URL configuration

In Supabase Authentication URL Configuration:

- Set the Site URL to `https://newbooks.co.za` after the custom domain is active.
- Retain the local development URL while local testing continues.
- Add only the redirect URLs actually used by the application.

The current administrator login uses email and password rather than OAuth, but the correct Site URL prevents future email or password-recovery redirects from returning to localhost.

## 6. Preview smoke test

Before connecting the custom domain, verify on the Vercel Preview URL:

- Storefront loads and the published book appears.
- Book detail modal opens.
- Basket persists through a refresh.
- Test order is created with a server-calculated total.
- Administrator login works for both authorised administrators.
- Test order appears in the admin queue.
- Marking payment received unlocks secure delivery.
- A protected download opens the private PDF.
- Download count and audit history update.
- Delivery can be recorded as fulfilled.

Use test details and do not make a real payment.

## 7. Connect `newbooks.co.za`

In Vercel, add:

- `newbooks.co.za`
- `www.newbooks.co.za`

Use the exact DNS records Vercel displays for the project. At the DNS provider, change only the web-hosting records required by Vercel.

**Do not remove or replace MX records or unrelated TXT records used by email.** Vercel does not host email. Preserve existing Axxess email configuration.

Choose the apex domain as canonical and redirect `www` to `newbooks.co.za`.

Wait until Vercel reports the domain and certificate as valid before proceeding.

## 8. Automated production verification

After the domain is live, run:

```powershell
.\VERIFY-BOOK-CORNER-PRODUCTION.ps1 -BaseUrl "https://newbooks.co.za"
```

The script checks HTTPS, health status, security headers, crawler exclusions, sitemap availability, admin noindex protection and invalid download-token rejection.

## 9. Final live transaction test

Perform one controlled order on the live domain:

1. Add the published book to the basket.
2. Place an EFT test order using an administrator-controlled email address.
3. Confirm the customer reference and admin queue record match.
4. Mark the order paid.
5. Generate a short-lived protected link.
6. Open it once in an Incognito window.
7. Confirm the PDF opens and the private Storage path is not visible.
8. Record delivery.
9. Confirm the order is fulfilled and the audit trail is complete.

Do not expose the generated token in a screenshot. Regenerate any token that is accidentally shared.

## 10. Launch decision

Launch only when:

- Vercel Production deployment is green.
- Both domain variants resolve over HTTPS.
- Automated checks pass.
- Both administrator accounts can sign in.
- The live order and protected-delivery test passes.
- No private environment file or secret is tracked by Git.
- The Phase 8 commit and final snapshot have been created.
