import type { MetadataRoute } from 'next';

import { getStoreOrigin } from '@/lib/store-origin';

export default function robots(): MetadataRoute.Robots {
  const origin = getStoreOrigin();

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin/', '/api/', '/download/'],
    },
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
