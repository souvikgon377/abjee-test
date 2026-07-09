'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Minus, Plus, ShoppingBag, Trash2, Wallet, Package, Calendar, CheckCircle2, RefreshCw } from 'lucide-react';
import Header1 from '@/components/mvpblocks/header-1';
import Footer4Col from '@/components/mvpblocks/footer-4col';
import { useAuth } from '@/contexts/AuthContext';

const CART_STORAGE_KEY = 'abjee-store-cart';
const CART_UPDATED_EVENT = 'abjee-store-cart-updated';

type CartItem = {
  id: string;
  title: string;
  price: number;
  currency?: string;
  image2dUrl?: string;
  quantity: number;
  size?: string | null;
  addedAt?: number;
};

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

const readCart = (): CartItem[] => {
  if (typeof window === 'undefined') return [];

  try {
    const rows = JSON.parse(window.localStorage.getItem(CART_STORAGE_KEY) || '[]');
    if (!Array.isArray(rows)) return [];

    return rows
      .map((row) => ({
        id: String(row?.id || ''),
        title: String(row?.title || 'ABJee Store item'),
        price: Number(row?.price || 0),
        currency: typeof row?.currency === 'string' ? row.currency : 'INR',
        image2dUrl: typeof row?.image2dUrl === 'string' ? row.image2dUrl : '',
        quantity: Math.max(1, Number(row?.quantity || 1)),
        size: row?.size ? String(row.size) : null,
        addedAt: Number(row?.addedAt || 0) || undefined,
      }))
      .filter((row) => row.id);
  } catch {
    return [];
  }
};

export default function AbjeeStoreCartPage() {
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [useWalletPoints, setUseWalletPoints] = useState(false);
  const { currentUser, userProfile } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  useEffect(() => {
    setCartItems(readCart());
  }, []);

  useEffect(() => {
    if (!currentUser) {
      setOrders([]);
      return;
    }

    let isMounted = true;
    const fetchOrders = async () => {
      setLoadingOrders(true);
      try {
        const firebaseAuth = (await import('@/lib/firebase')).auth;
        const firebaseUser = firebaseAuth.currentUser;
        if (!firebaseUser) return;
        const token = await firebaseUser.getIdToken();
        const res = await fetch('/api/abjee-store/orders', {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        const payload = await res.json();
        if (res.ok && payload.success && isMounted) {
          setOrders(payload.data || []);
        }
      } catch (err) {
        console.error('Failed to load orders', err);
      } finally {
        if (isMounted) setLoadingOrders(false);
      }
    };

    void fetchOrders();
    return () => {
      isMounted = false;
    };
  }, [currentUser]);

  const currency = cartItems[0]?.currency || 'INR';
  const itemCount = cartItems.reduce((total, item) => total + item.quantity, 0);
  const subtotal = useMemo(
    () => cartItems.reduce((total, item) => total + Number(item.price || 0) * Number(item.quantity || 0), 0),
    [cartItems],
  );
  const wallet = (userProfile as any)?.wallet || {};
  const availableWalletPoints = Math.max(0, Math.floor(Number(wallet.availablePoints || 0)));
  const redeemableWalletAmount = Math.min(subtotal, availableWalletPoints);
  const walletDiscount = useWalletPoints ? redeemableWalletAmount : 0;
  const payableAmount = Math.max(0, subtotal - walletDiscount);

  const saveCart = (nextItems: CartItem[]) => {
    setCartItems(nextItems);
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(nextItems));
    window.dispatchEvent(new Event(CART_UPDATED_EVENT));
  };

  const updateQuantity = (target: CartItem, nextQuantity: number) => {
    const safeQuantity = Math.max(1, Math.min(99, nextQuantity));
    saveCart(cartItems.map((item) => (
      item.id === target.id && item.size === target.size
        ? { ...item, quantity: safeQuantity, addedAt: Date.now() }
        : item
    )));
  };

  const removeItem = (target: CartItem) => {
    saveCart(cartItems.filter((item) => !(item.id === target.id && item.size === target.size)));
  };

  const clearCart = () => saveCart([]);

  useEffect(() => {
    if (redeemableWalletAmount <= 0) {
      setUseWalletPoints(false);
    }
  }, [redeemableWalletAmount]);

  return (
    <div className="min-h-screen bg-white font-sans text-slate-950 dark:bg-black dark:text-white">
      <Header1 />
      <div className="h-10 bg-white dark:bg-black" />

      <main className="mx-auto max-w-5xl px-4 py-8 lg:py-12">
        <Link
          href="/abjee-store"
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 transition hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to store
        </Link>

        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-sm font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/20 dark:text-rose-300">
              <ShoppingBag className="h-4 w-4" />
              ABJee Store
            </div>
            <h1 className="text-4xl font-black tracking-tight md:text-5xl">Your cart</h1>
          </div>
          {cartItems.length > 0 ? (
            <button
              type="button"
              onClick={clearCart}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 px-4 text-sm font-bold text-slate-700 transition hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:text-slate-200"
            >
              Clear cart
            </button>
          ) : null}
        </div>

        {cartItems.length === 0 ? (
          <div className="flex min-h-80 flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-8 text-center dark:border-slate-800 dark:bg-slate-950">
            <ShoppingBag className="mb-3 h-9 w-9 text-rose-600" />
            <h2 className="text-2xl font-bold">Your cart is empty</h2>
            <p className="mt-2 max-w-md text-sm text-slate-600 dark:text-slate-300">
              Add store goodies from the product page and they will appear here.
            </p>
            <Link
              href="/abjee-store"
              className="mt-5 inline-flex h-11 items-center justify-center rounded-lg bg-rose-600 px-5 text-sm font-bold text-white transition hover:bg-rose-700"
            >
              Browse store
            </Link>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
            <div className="space-y-4">
              {cartItems.map((item) => (
                <article key={`${item.id}-${item.size || 'default'}`} className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
                  <div className="grid gap-4 sm:grid-cols-[112px_1fr_auto] sm:items-center">
                    <div className="h-28 w-28 overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-900">
                      {item.image2dUrl ? (
                        <img src={item.image2dUrl} alt={item.title} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <ShoppingBag className="h-6 w-6 text-slate-400" />
                        </div>
                      )}
                    </div>

                    <div>
                      <h2 className="text-lg font-bold">{item.title}</h2>
                      {item.size ? <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Size: {item.size}</p> : null}
                      <p className="mt-2 text-sm font-bold text-rose-600 dark:text-rose-300">{formatPrice(item.price, item.currency)}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                      <div className="inline-flex h-10 items-center overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-black">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item, item.quantity - 1)}
                          className="flex h-10 w-10 items-center justify-center transition hover:bg-slate-100 dark:hover:bg-slate-900"
                          aria-label={`Decrease quantity for ${item.title}`}
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="flex h-10 min-w-12 items-center justify-center border-x border-slate-200 px-4 text-sm font-bold dark:border-slate-700">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item, item.quantity + 1)}
                          className="flex h-10 w-10 items-center justify-center transition hover:bg-slate-100 dark:hover:bg-slate-900"
                          aria-label={`Increase quantity for ${item.title}`}
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeItem(item)}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-rose-300 hover:text-rose-600 dark:border-slate-700"
                        aria-label={`Remove ${item.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <aside className="h-fit rounded-lg border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950">
              <h2 className="text-lg font-bold">Order summary</h2>
              <div className="mt-5 space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-300">Items</span>
                  <span className="font-bold">{itemCount}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-300">Subtotal</span>
                  <span className="font-bold">{formatPrice(subtotal, currency)}</span>
                </div>

                <label className={`block rounded-lg border p-3 transition ${
                  currentUser && redeemableWalletAmount > 0
                    ? 'cursor-pointer border-emerald-200 bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/20'
                    : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-black/30'
                }`}>
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={useWalletPoints}
                      disabled={!currentUser || redeemableWalletAmount <= 0}
                      onChange={(event) => setUseWalletPoints(event.target.checked)}
                      className="mt-1 h-4 w-4 rounded border-slate-300 accent-emerald-600 disabled:cursor-not-allowed"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-sm font-bold">
                        <Wallet className="h-4 w-4 text-emerald-600" />
                        Redeem ABJee Wallet points
                      </div>
                      {currentUser ? (
                        <div className="mt-1 space-y-1 text-xs leading-5 text-slate-600 dark:text-slate-300">
                          <p>Available: {availableWalletPoints} RB points</p>
                          <p>Redeemable now: {formatPrice(redeemableWalletAmount, currency)}</p>
                        </div>
                      ) : (
                        <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                          Sign in to redeem wallet points.
                        </p>
                      )}
                    </div>
                  </div>
                </label>

                {useWalletPoints ? (
                  <div className="flex justify-between text-sm text-emerald-700 dark:text-emerald-300">
                    <span>Wallet discount</span>
                    <span className="font-bold">- {formatPrice(walletDiscount, currency)}</span>
                  </div>
                ) : null}

                <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">Amount to be paid</span>
                    <span className="text-2xl font-black text-rose-600 dark:text-rose-300">{formatPrice(payableAmount, currency)}</span>
                  </div>
                </div>
              </div>

              <Link
                href={`/abjee-store/checkout${useWalletPoints ? '?wallet=1' : ''}`}
                className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-5 text-sm font-bold text-white transition hover:bg-rose-700"
              >
                Buy now
              </Link>
              <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">
                Continue to delivery details and secure Razorpay payment.
              </p>
            </aside>
          </div>
        )}
        {/* Orders Section */}
        {currentUser ? (
          <section className="mt-16 border-t border-slate-200 pt-12 dark:border-slate-800">
            <div className="mb-8 flex items-center gap-2">
              <Package className="h-6 w-6 text-rose-600" />
              <h2 className="text-2xl font-black tracking-tight text-slate-950 dark:text-white">Your Orders</h2>
            </div>

            {loadingOrders ? (
              <div className="flex min-h-32 items-center justify-center">
                <RefreshCw className="h-6 w-6 animate-spin text-slate-400" />
              </div>
            ) : orders.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 p-8 text-center dark:border-slate-800 dark:bg-slate-950/20">
                <ShoppingBag className="mx-auto h-8 w-8 text-slate-400" />
                <h3 className="mt-2 text-sm font-semibold">No orders yet</h3>
                <p className="mt-1 text-xs text-slate-500">Your store purchases will appear here.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((order) => (
                  <div
                    key={order.id}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-950/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 bg-slate-50/50 px-5 py-4 dark:border-slate-800/60 dark:bg-slate-900/20">
                      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
                        <div>
                          <span className="font-medium text-slate-400">Order ID: </span>
                          <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{order.id}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          <span>{new Date(order.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</span>
                        </div>
                      </div>
                      <div>
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize border ${
                          order.status === 'paid'
                            ? 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:bg-emerald-950/20 dark:text-emerald-400'
                            : 'bg-amber-500/10 text-amber-700 border-amber-500/20 dark:bg-amber-950/20 dark:text-amber-400'
                        }`}>
                          {order.status === 'paid' ? <CheckCircle2 className="h-3 w-3" /> : null}
                          {order.status}
                        </span>
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100 px-5 dark:divide-slate-800/50">
                      {order.items?.map((item: any, idx: number) => (
                        <div key={idx} className="flex items-center gap-4 py-4">
                          {item.image2dUrl ? (
                            <img
                              src={item.image2dUrl}
                              alt={item.title}
                              className="h-12 w-12 rounded-lg object-cover bg-slate-50 border border-slate-100 dark:border-slate-800 dark:bg-slate-900"
                            />
                          ) : (
                            <div className="h-12 w-12 rounded-lg bg-slate-100 flex items-center justify-center dark:bg-slate-900">
                              <Package className="h-5 w-5 text-slate-400" />
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">{item.title}</h4>
                            <p className="mt-1 text-xs text-slate-500">
                              Qty: {item.quantity} {item.size ? `| Size: ${item.size}` : ''}
                            </p>
                          </div>
                          <div className="text-sm font-bold text-slate-900 dark:text-white text-right">
                            {formatPrice(item.price * item.quantity, item.currency)}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="border-t border-slate-100/80 bg-slate-50/20 px-5 py-3.5 flex justify-between items-center text-sm dark:border-slate-800/50 dark:bg-slate-900/5">
                      <span className="font-medium text-slate-500">Total amount</span>
                      <span className="font-extrabold text-rose-600 dark:text-rose-400">
                        {formatPrice(order.amount, order.currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : null}
      </main>

      <Footer4Col />
    </div>
  );
}
