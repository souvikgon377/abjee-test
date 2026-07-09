'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ShoppingCart } from 'lucide-react';

const CART_STORAGE_KEY = 'abjee-store-cart';
const CART_UPDATED_EVENT = 'abjee-store-cart-updated';

type CartRow = {
  quantity?: number;
};

const getCartCount = () => {
  if (typeof window === 'undefined') return 0;

  try {
    const rows = JSON.parse(window.localStorage.getItem(CART_STORAGE_KEY) || '[]');
    if (!Array.isArray(rows)) return 0;
    return rows.reduce((total: number, row: CartRow) => total + Math.max(0, Number(row?.quantity || 0)), 0);
  } catch {
    return 0;
  }
};

export function AbjeeStoreCartButton() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const refreshCount = () => setCount(getCartCount());

    refreshCount();
    window.addEventListener('storage', refreshCount);
    window.addEventListener(CART_UPDATED_EVENT, refreshCount);

    return () => {
      window.removeEventListener('storage', refreshCount);
      window.removeEventListener(CART_UPDATED_EVENT, refreshCount);
    };
  }, []);

  return (
    <Link
      href="/abjee-store/cart"
      className="fixed bottom-6 right-6 z-50 inline-flex h-14 w-14 items-center justify-center rounded-full border border-rose-200 bg-rose-600 text-white shadow-2xl shadow-rose-900/25 transition hover:-translate-y-0.5 hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 dark:border-rose-500/40"
      aria-label={`ABJee Store cart${count > 0 ? ` with ${count} item${count === 1 ? '' : 's'}` : ''}`}
      title="ABJee Store cart"
    >
      <ShoppingCart className="h-6 w-6" />
      {count > 0 ? (
        <span className="absolute -right-1 -top-1 flex min-h-6 min-w-6 items-center justify-center rounded-full border-2 border-white bg-slate-950 px-1.5 text-[11px] font-black text-white dark:border-black">
          {count > 99 ? '99+' : count}
        </span>
      ) : null}
    </Link>
  );
}
