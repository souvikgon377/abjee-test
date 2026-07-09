'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Box, Cuboid, RefreshCw, ShoppingBag } from 'lucide-react';
import Header1 from '@/components/mvpblocks/header-1';
import Footer4Col from '@/components/mvpblocks/footer-4col';
import { AbjeeStoreCartButton } from '@/components/ui/abjee-store-cart-button';
import { htmlToPlainText } from '@/lib/richTextDisplay';
import type { AbjeeStoreItem } from '@/types/abjeeStore';

const formatPrice = (price: number, currency = 'INR') => {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: price % 1 === 0 ? 0 : 2,
    }).format(price);
  } catch {
    return `${currency} ${price.toLocaleString('en-IN')}`;
  }
};

export default function AbjeeStorePage() {
  const [items, setItems] = useState<AbjeeStoreItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let isMounted = true;

    const loadItems = async () => {
      setLoading(true);
      setError('');
      try {
        const response = await fetch('/api/abjee-store?limit=80');
        const payload = await response.json();
        if (!response.ok || !payload.success) {
          throw new Error(payload?.message || 'Failed to load store items.');
        }

        if (isMounted) {
          setItems(Array.isArray(payload.data) ? payload.data : []);
        }
      } catch (fetchError) {
        if (isMounted) {
          setError(fetchError instanceof Error ? fetchError.message : 'Failed to load store items.');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    void loadItems();

    return () => {
      isMounted = false;
    };
  }, []);

  const featuredItem = useMemo(() => items[0], [items]);

  return (
    <div className="min-h-screen bg-white font-sans text-slate-950 dark:bg-black dark:text-white">
      <Header1 />
      <div className="h-10 bg-white dark:bg-black" />

      <main>
        <section className="border-b border-slate-200 bg-linear-to-br from-white via-rose-50 to-sky-50 dark:border-slate-800 dark:from-black dark:via-rose-950/20 dark:to-sky-950/20">
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-10 md:grid-cols-[1.05fr_0.95fr] md:items-center lg:py-14">
            <div>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-rose-200 bg-white px-3 py-1 text-sm font-medium text-rose-700 dark:border-rose-900/60 dark:bg-slate-950 dark:text-rose-300">
                <ShoppingBag className="h-4 w-4" />
                ABJee Store
              </div>
              <h1 className="max-w-3xl text-4xl font-black tracking-tight text-slate-950 dark:text-white md:text-5xl">
                Travel goodies from the ABJee world.
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600 dark:text-slate-300">
                Discover official ABJee merch, collectibles, and digital-ready goodies. Admin-published 2D previews and 3D assets appear here as soon as they go live.
              </p>
            </div>

            <div className="relative min-h-72 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 shadow-xl dark:border-slate-800 dark:bg-slate-950">
              {featuredItem?.image2dUrl ? (
                <img src={featuredItem.image2dUrl} alt={featuredItem.title} className="absolute inset-0 h-full w-full object-cover opacity-95 dark:opacity-80" />
              ) : (
                <div className="absolute inset-0 bg-linear-to-br from-white via-rose-50 to-sky-50 dark:from-slate-900 dark:via-rose-900 dark:to-sky-900" />
              )}
              <div className="absolute inset-0 bg-linear-to-t from-white via-white/30 to-transparent dark:from-black/80 dark:via-black/25 dark:to-transparent" />
              <div className="absolute bottom-0 left-0 right-0 p-6">
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-rose-700 dark:text-rose-200">
                  <Box className="h-4 w-4" />
                  Featured goodie
                </div>
                <h2 className="text-2xl font-bold text-slate-950 dark:text-white">{featuredItem?.title || 'New goodies arriving soon'}</h2>
                <p className="mt-2 line-clamp-2 text-sm text-slate-700 dark:text-slate-200">
                  {featuredItem?.description ? htmlToPlainText(featuredItem.description) : 'The admin team can publish store items from the dashboard.'}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-10">
          {loading ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className="h-96 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-900" />
              ))}
            </div>
          ) : error ? (
            <div className="flex min-h-64 flex-col items-center justify-center rounded-lg border border-rose-200 bg-rose-50 p-8 text-center dark:border-rose-900/50 dark:bg-rose-950/20">
              <RefreshCw className="mb-3 h-7 w-7 text-rose-600" />
              <h2 className="text-xl font-bold">Could not load the store</h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{error}</p>
            </div>
          ) : items.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-8 text-center dark:border-slate-800 dark:bg-slate-950">
              <ShoppingBag className="mb-3 h-8 w-8 text-rose-600" />
              <h2 className="text-xl font-bold">No goodies are live yet</h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Published admin items will appear here.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <Link
                  key={item.id}
                  href={`/abjee-store/${item.id}`}
                  className="group flex h-full flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:border-rose-300 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-rose-500/70"
                  aria-label={`View details for ${item.title}`}
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-slate-900">
                    <img src={item.image2dUrl} alt={item.title} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" loading="lazy" />
                    {item.image3dUrl ? (
                      <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/75 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
                        <Cuboid className="h-3.5 w-3.5" />
                        3D
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <div className="mb-3 flex items-start justify-between gap-4">
                      <h2 className="text-lg font-bold leading-snug text-slate-950 dark:text-white">{item.title}</h2>
                      <span className="shrink-0 rounded-md bg-rose-50 px-2.5 py-1 text-sm font-bold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                        {formatPrice(Number(item.price || 0), item.currency)}
                      </span>
                    </div>
                    <p className="line-clamp-3 text-sm leading-6 text-slate-600 dark:text-slate-300">{htmlToPlainText(item.description)}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>

      <Footer4Col />
      <AbjeeStoreCartButton />
    </div>
  );
}
