'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Loader2, LockKeyhole, ShoppingBag, Wallet } from 'lucide-react';
import Header1 from '@/components/mvpblocks/header-1';
import Footer4Col from '@/components/mvpblocks/footer-4col';
import { useAuth } from '@/contexts/AuthContext';
import { auth } from '@/lib/firebase';
import { getAuthRedirectHref } from '@/lib/authRedirect';
import confetti from 'canvas-confetti';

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
};

type DeliveryForm = {
  fullName: string;
  email: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  notes: string;
};

const EMPTY_DELIVERY: DeliveryForm = {
  fullName: '',
  email: '',
  phone: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'India',
  notes: '',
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
      }))
      .filter((row) => row.id);
  } catch {
    return [];
  }
};

const triggerConfettiAnimation = () => {
  try {
    const duration = 2.2 * 1000;
    const end = Date.now() + duration;

    (function frame() {
      confetti({
        particleCount: 5,
        angle: 60,
        spread: 55,
        origin: { x: 0, y: 0.8 },
      });
      confetti({
        particleCount: 5,
        angle: 120,
        spread: 55,
        origin: { x: 1, y: 0.8 },
      });

      if (Date.now() < end) {
        requestAnimationFrame(frame);
      }
    })();
  } catch (err) {
    console.error('Confetti animation failed', err);
  }
};

export default function AbjeeStoreCheckoutPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser, userProfile, refreshUserProfile } = useAuth();
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [delivery, setDelivery] = useState<DeliveryForm>(EMPTY_DELIVERY);
  const [useWalletPoints, setUseWalletPoints] = useState(searchParams.get('wallet') === '1');
  const [processing, setProcessing] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    setCartItems(readCart());
  }, []);

  useEffect(() => {
    setDelivery((prev) => ({
      ...prev,
      fullName: prev.fullName || userProfile?.displayName || currentUser?.displayName || '',
      email: prev.email || userProfile?.email || currentUser?.email || '',
      phone: prev.phone || (userProfile as any)?.phoneNumber || '',
    }));
  }, [currentUser, userProfile]);

  const currency = cartItems[0]?.currency || 'INR';
  const subtotal = useMemo(
    () => cartItems.reduce((total, item) => total + Number(item.price || 0) * Number(item.quantity || 0), 0),
    [cartItems],
  );
  const wallet = (userProfile as any)?.wallet || {};
  const availableWalletPoints = Math.max(0, Math.floor(Number(wallet.availablePoints || 0)));
  const walletDiscount = useWalletPoints ? Math.min(subtotal, availableWalletPoints) : 0;
  const payableAmount = Math.max(0, subtotal - walletDiscount);

  useEffect(() => {
    if (!currentUser || availableWalletPoints <= 0 || subtotal <= 0) {
      setUseWalletPoints(false);
    }
  }, [availableWalletPoints, currentUser, subtotal]);

  const loadRazorpayScript = useCallback(async () => {
    if (typeof window === 'undefined') return false;
    if ((window as any).Razorpay) return true;

    return new Promise<boolean>((resolve) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  }, []);

  const updateDelivery = (key: keyof DeliveryForm, value: string) => {
    setDelivery((prev) => ({ ...prev, [key]: value }));
  };

  const validateDelivery = () => {
    const required: Array<keyof DeliveryForm> = ['fullName', 'email', 'phone', 'addressLine1', 'city', 'state', 'postalCode'];
    return required.every((key) => delivery[key].trim().length > 0);
  };

  const clearCartAfterSuccess = () => {
    window.localStorage.setItem(CART_STORAGE_KEY, '[]');
    window.dispatchEvent(new Event(CART_UPDATED_EVENT));
    setCartItems([]);
  };

  const startPayment = async () => {
    setMessage('');

    if (!currentUser || !auth.currentUser) {
      router.push(getAuthRedirectHref('/abjee-store/checkout'));
      return;
    }

    if (cartItems.length === 0) {
      setMessage('Your cart is empty.');
      return;
    }

    if (!validateDelivery()) {
      setMessage('Please complete all required delivery fields.');
      return;
    }

    setProcessing(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const orderRes = await fetch('/api/abjee-store/razorpay/order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          items: cartItems.map((item) => ({ id: item.id, quantity: item.quantity, size: item.size || null })),
          delivery,
          useWalletPoints,
        }),
      });

      const orderPayload = await orderRes.json().catch(() => ({}));
      if (!orderRes.ok || !orderPayload?.success) {
        throw new Error(orderPayload?.message || 'Failed to start checkout.');
      }

      const orderData = orderPayload.data;

      if (orderData.requiresPayment === false) {
        triggerConfettiAnimation();
        clearCartAfterSuccess();
        void refreshUserProfile?.();
        setMessage('Order placed successfully using ABJee Wallet points.');
        setTimeout(() => router.push('/abjee-store'), 2200);
        return;
      }

      const scriptReady = await loadRazorpayScript();
      if (!scriptReady) {
        throw new Error('Unable to load Razorpay checkout. Please try again.');
      }

      const checkout = new (window as any).Razorpay({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'ABjee Travel',
        description: 'ABJee Store purchase',
        order_id: orderData.orderId,
        handler: async (response: any) => {
          try {
            const verifyRes = await fetch('/api/abjee-store/razorpay/verify', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                ...response,
                storeOrderId: orderData.storeOrderId,
              }),
            });

            const verifyPayload = await verifyRes.json().catch(() => ({}));
            if (!verifyRes.ok || !verifyPayload?.success) {
              throw new Error(verifyPayload?.message || 'Payment verification failed.');
            }

            triggerConfettiAnimation();
            clearCartAfterSuccess();
            void refreshUserProfile?.();
            setMessage('Payment confirmed successfully. Your ABJee Store order is placed.');
            setTimeout(() => router.push('/abjee-store'), 2200);
          } catch (error: any) {
            setMessage(error?.message || 'Payment verification failed. Please contact support.');
          }
        },
        prefill: {
          name: delivery.fullName,
          email: delivery.email,
          contact: delivery.phone,
        },
        theme: {
          color: '#e11d48',
        },
        modal: {
          ondismiss: () => setProcessing(false),
        },
      });

      checkout.open();
    } catch (error: any) {
      setMessage(error?.message || 'Failed to start payment. Please try again.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="min-h-screen bg-white font-sans text-slate-950 dark:bg-black dark:text-white">
      <Header1 />
      <div className="h-10 bg-white dark:bg-black" />

      <main className="mx-auto max-w-6xl px-4 py-8 lg:py-12">
        <Link
          href="/abjee-store/cart"
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 transition hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to cart
        </Link>

        <div className="mb-8">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-sm font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/20 dark:text-rose-300">
            <LockKeyhole className="h-4 w-4" />
            Secure checkout
          </div>
          <h1 className="text-4xl font-black tracking-tight md:text-5xl">Delivery details</h1>
        </div>

        {cartItems.length === 0 ? (
          <div className="flex min-h-80 flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-8 text-center dark:border-slate-800 dark:bg-slate-950">
            <ShoppingBag className="mb-3 h-9 w-9 text-rose-600" />
            <h2 className="text-2xl font-bold">Your cart is empty</h2>
            <Link href="/abjee-store" className="mt-5 inline-flex h-11 items-center justify-center rounded-lg bg-rose-600 px-5 text-sm font-bold text-white transition hover:bg-rose-700">
              Browse store
            </Link>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
            <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950">
              <h2 className="text-xl font-bold">Shipping information</h2>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Field label="Full name *" value={delivery.fullName} onChange={(value) => updateDelivery('fullName', value)} />
                <Field label="Email *" type="email" value={delivery.email} onChange={(value) => updateDelivery('email', value)} />
                <Field label="Phone *" value={delivery.phone} onChange={(value) => updateDelivery('phone', value)} />
                <Field label="Postal code *" value={delivery.postalCode} onChange={(value) => updateDelivery('postalCode', value)} />
                <Field className="sm:col-span-2" label="Address line 1 *" value={delivery.addressLine1} onChange={(value) => updateDelivery('addressLine1', value)} />
                <Field className="sm:col-span-2" label="Address line 2" value={delivery.addressLine2} onChange={(value) => updateDelivery('addressLine2', value)} />
                <Field label="City *" value={delivery.city} onChange={(value) => updateDelivery('city', value)} />
                <Field label="State *" value={delivery.state} onChange={(value) => updateDelivery('state', value)} />
                <Field label="Country" value={delivery.country} onChange={(value) => updateDelivery('country', value)} />
                <label className="space-y-2 sm:col-span-2">
                  <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Delivery notes</span>
                  <textarea
                    value={delivery.notes}
                    onChange={(event) => updateDelivery('notes', event.target.value)}
                    rows={3}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:border-slate-700 dark:bg-black dark:focus:ring-rose-950/40"
                    placeholder="Landmark, preferred delivery time, or other notes"
                  />
                </label>
              </div>
            </section>

            <aside className="h-fit rounded-lg border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950">
              <h2 className="text-lg font-bold">Payment summary</h2>
              <div className="mt-5 space-y-3">
                {cartItems.map((item) => (
                  <div key={`${item.id}-${item.size || 'default'}`} className="flex justify-between gap-4 text-sm">
                    <span className="text-slate-600 dark:text-slate-300">
                      {item.title} x {item.quantity}{item.size ? ` (${item.size})` : ''}
                    </span>
                    <span className="font-bold">{formatPrice(item.price * item.quantity, item.currency)}</span>
                  </div>
                ))}
                <div className="border-t border-slate-200 pt-3 dark:border-slate-800" />
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-300">Subtotal</span>
                  <span className="font-bold">{formatPrice(subtotal, currency)}</span>
                </div>

                {currentUser && availableWalletPoints > 0 ? (
                  <div className="my-2 flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-black">
                    <input
                      id="use-wallet-checkout"
                      type="checkbox"
                      checked={useWalletPoints}
                      disabled={subtotal <= 0}
                      onChange={(event) => setUseWalletPoints(event.target.checked)}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                    />
                    <label htmlFor="use-wallet-checkout" className="cursor-pointer select-none">
                      <div className="flex items-center gap-2 text-sm font-bold">
                        <Wallet className="h-4 w-4 text-emerald-600" />
                        Redeem ABJee Wallet points
                      </div>
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Available: {availableWalletPoints} RB points
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-400 dark:text-slate-500">
                        Redeemable now: {formatPrice(Math.min(subtotal, availableWalletPoints), currency)}
                      </div>
                    </label>
                  </div>
                ) : null}

                {useWalletPoints ? (
                  <div className="flex justify-between text-sm text-emerald-700 dark:text-emerald-300">
                    <span className="inline-flex items-center gap-1">
                      <Wallet className="h-4 w-4" />
                      Wallet discount
                    </span>
                    <span className="font-bold">- {formatPrice(walletDiscount, currency)}</span>
                  </div>
                ) : null}
                <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-600 dark:text-slate-300">Pay now</span>
                    <span className="text-2xl font-black text-rose-600 dark:text-rose-300">{formatPrice(payableAmount, currency)}</span>
                  </div>
                </div>
              </div>

              {message ? (
                <div className="mt-4 flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-800 dark:border-sky-900/50 dark:bg-sky-950/20 dark:text-sky-200">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  {message}
                </div>
              ) : null}

              <button
                type="button"
                onClick={startPayment}
                disabled={processing || cartItems.length === 0}
                className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-5 text-sm font-bold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockKeyhole className="h-4 w-4" />}
                {payableAmount <= 0 ? 'Place order' : 'Pay with Razorpay'}
              </button>
              <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">
                Payments are processed securely through Razorpay. Wallet discounts are applied before payment.
              </p>
            </aside>
          </div>
        )}
      </main>

      <Footer4Col />
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  className = '',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  className?: string;
}) {
  return (
    <label className={`space-y-2 ${className}`}>
      <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100 dark:border-slate-700 dark:bg-black dark:focus:ring-rose-950/40"
      />
    </label>
  );
}
