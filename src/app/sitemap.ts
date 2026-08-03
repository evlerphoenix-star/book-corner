import type { MetadataRoute } from 'next';

import { getStoreOrigin } from '@/lib/store-origin';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: getStoreOrigin(),
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1,
    },
  ];
}
