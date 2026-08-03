function normaliseOrigin(value: string): string {
  const trimmed = value.trim().replace(/\/$/, '');
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/**
 * Returns the public origin used for canonical metadata and customer delivery links.
 *
 * Production should set NEXT_PUBLIC_STORE_DOMAIN=newbooks.co.za. Vercel preview
 * deployments fall back to their deployment URL, while local development uses
 * localhost.
 */
export function getStoreOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_STORE_DOMAIN?.trim();
  if (configured) return normaliseOrigin(configured);

  const deploymentUrl = process.env.VERCEL_URL?.trim();
  if (deploymentUrl) return normaliseOrigin(deploymentUrl);

  const productionUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (productionUrl) return normaliseOrigin(productionUrl);

  return 'http://localhost:3000';
}
