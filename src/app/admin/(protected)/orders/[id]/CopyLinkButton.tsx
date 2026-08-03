'use client';

import { useState } from 'react';

export function CopyLinkButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      className="rounded-lg border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-700 transition hover:border-amber-500 hover:text-amber-800"
      onClick={copyLink}
      type="button"
    >
      {copied ? 'Copied' : 'Copy secure link'}
    </button>
  );
}
