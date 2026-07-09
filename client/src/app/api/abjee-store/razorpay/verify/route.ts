import { createHmac } from 'crypto';
import { NextRequest } from 'next/server';
import { authenticateRequest, AuthError, invalidateUserProfileCache } from '@/lib/server/auth';
import { fail, ok } from '@/lib/server/http';
import { adminDb, FieldValue } from '@/lib/server/firebaseAdminFirestore';
import { sendEmail } from '@/lib/server/mail';
import { generateOrderPlacedEmailHtml } from '@/lib/server/storeMailTemplates';

export const runtime = 'nodejs';

const getRazorpayAuth = () => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new Error('Razorpay credentials are missing');
  }

  return {
    keySecret,
    authHeader: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
  };
};

const redeemStoreWalletPoints = async (input: {
  userId: string;
  amount: number;
  orderId: string;
  paymentId: string;
}) => {
  const requestedAmount = Math.max(0, Math.floor(Number(input.amount || 0)));
  if (requestedAmount <= 0) return { redeemedAmount: 0, wallet: null };

  const userRef = adminDb.collection('users').doc(input.userId);
  const walletTransactionRef = userRef.collection('walletTransactions').doc();

  return adminDb.runTransaction(async (transaction) => {
    const userSnap = await transaction.get(userRef);
    if (!userSnap.exists) {
      throw new Error('User profile not found.');
    }

    const userData = userSnap.data() as Record<string, any>;
    const rawWallet = userData.wallet && typeof userData.wallet === 'object' ? userData.wallet : {};
    const availablePoints = Math.max(0, Math.floor(Number(rawWallet.availablePoints || 0)));

    if (availablePoints < requestedAmount) {
      throw new Error('Available ABJee Wallet points changed. Please contact support.');
    }

    const monthly = rawWallet.monthly && typeof rawWallet.monthly === 'object' ? rawWallet.monthly : {};
    const updatedWallet = {
      availablePoints: availablePoints - requestedAmount,
      lifetimeEarnedPoints: Math.max(0, Math.floor(Number(rawWallet.lifetimeEarnedPoints || 0))),
      lifetimeRedeemedPoints: Math.max(0, Math.floor(Number(rawWallet.lifetimeRedeemedPoints || 0))) + requestedAmount,
      lifetimeRedeemedRupees: Math.max(0, Math.floor(Number(rawWallet.lifetimeRedeemedRupees || 0))) + requestedAmount,
      monthly,
      updatedAt: FieldValue.serverTimestamp(),
    };

    transaction.set(userRef, { wallet: updatedWallet, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    transaction.set(walletTransactionRef, {
      type: 'store_wallet_redemption',
      points: requestedAmount,
      rupees: requestedAmount,
      requestedAmount,
      orderId: input.orderId,
      paymentId: input.paymentId,
      createdAt: FieldValue.serverTimestamp(),
    });

    return { redeemedAmount: requestedAmount, wallet: updatedWallet };
  });
};

export async function POST(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    const body = await req.json().catch(() => ({}));

    const razorpayOrderId = String(body.razorpay_order_id || '').trim();
    const razorpayPaymentId = String(body.razorpay_payment_id || '').trim();
    const razorpaySignature = String(body.razorpay_signature || '').trim();
    const storeOrderId = String(body.storeOrderId || '').trim();

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !storeOrderId) {
      return fail('Missing payment verification fields.', 400);
    }

    const orderRef = adminDb.collection('abjeeStoreOrders').doc(storeOrderId);
    const orderSnap = await orderRef.get();
    if (!orderSnap.exists) {
      return fail('Store order record not found.', 404);
    }

    const orderData = orderSnap.data() as Record<string, any>;
    if (orderData.userId !== user.id) {
      return fail('Order does not belong to current user.', 403);
    }
    if (orderData.razorpayOrderId !== razorpayOrderId) {
      return fail('Razorpay order mismatch.', 400);
    }
    if (orderData.status === 'paid') {
      return ok({ message: 'Payment already verified.', orderId: storeOrderId });
    }

    const { keySecret, authHeader } = getRazorpayAuth();
    const expectedSignature = createHmac('sha256', keySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest('hex');

    if (expectedSignature !== razorpaySignature) {
      return fail('Invalid Razorpay signature.', 400);
    }

    const paymentRes = await fetch(`https://api.razorpay.com/v1/payments/${razorpayPaymentId}`, {
      method: 'GET',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
    });

    const paymentDetails = await paymentRes.json().catch(() => ({}));
    if (!paymentRes.ok) {
      return fail('Unable to validate payment with Razorpay.', 400);
    }

    const paymentStatus = String(paymentDetails?.status || '').toLowerCase();
    if (paymentStatus !== 'captured' && paymentStatus !== 'authorized') {
      return fail('Payment not completed.', 400);
    }

    let walletPointsRedeemed = Math.max(0, Math.floor(Number(orderData.walletPointsRedeemed || 0)));
    const walletDiscount = Math.max(0, Math.floor(Number(orderData.walletDiscount || 0)));
    const walletUserId = String(orderData.walletUserId || user.firebaseUid || user.id);

    if (walletDiscount > 0 && orderData.rbRedemptionStatus !== 'redeemed') {
      const redemption = await redeemStoreWalletPoints({
        userId: walletUserId,
        amount: walletDiscount,
        orderId: storeOrderId,
        paymentId: razorpayPaymentId,
      });
      walletPointsRedeemed = redemption.redeemedAmount;
      await invalidateUserProfileCache(walletUserId);
    }

    const now = new Date().toISOString();
    await orderRef.update({
      status: 'paid',
      razorpayPaymentId,
      razorpaySignature,
      razorpayPaymentStatus: paymentStatus,
      walletPointsRedeemed,
      rbRedemptionStatus: walletDiscount > 0 ? 'redeemed' : 'none',
      paidAt: now,
      verifiedAt: now,
      updatedAt: now,
    });

    const recipientEmail = String(orderData.delivery?.email || user.email || '').trim();
    if (recipientEmail) {
      const itemLines = Array.isArray(orderData.items)
        ? orderData.items.map((item: Record<string, any>) => `- ${item.title}${item.size ? ` (${item.size})` : ''} x ${item.quantity}: ₹${item.lineTotal}`).join('\n')
        : '';
      const emailText = `Hello ${orderData.delivery?.fullName || user.displayName || 'Traveler'},\n\nYour ABJee Store order has been paid successfully.\n\nOrder ID: ${storeOrderId}\nItems:\n${itemLines}\n\nSubtotal: ₹${orderData.subtotal}\nWallet Discount: ₹${walletDiscount}\nAmount Paid: ₹${orderData.amount}\n\nDelivery Address:\n${orderData.delivery?.addressLine1 || ''}\n${orderData.delivery?.addressLine2 || ''}\n${orderData.delivery?.city || ''}, ${orderData.delivery?.state || ''} ${orderData.delivery?.postalCode || ''}\n${orderData.delivery?.country || ''}\n\nRegards,\nABjee Travel Team`;

      try {
        const emailHtml = generateOrderPlacedEmailHtml({
          ...orderData,
          orderId: storeOrderId,
        });

        await sendEmail({
          to: recipientEmail,
          subject: 'ABJee Store Order Confirmed',
          text: emailText,
          html: emailHtml,
        });
      } catch (mailErr) {
        console.error('[StorePayment] Failed to send order email:', mailErr);
      }
    }

    return ok({
      message: 'Store payment verified successfully.',
      orderId: storeOrderId,
      paymentId: razorpayPaymentId,
    });
  } catch (error: any) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }
    return fail(error?.message || 'Failed to verify store payment', 500);
  }
}
