import { NextRequest } from 'next/server';
import { authenticateRequest, AuthError, requireAdmin } from '@/lib/server/auth';
import { fail, ok } from '@/lib/server/http';
import { adminDb } from '@/lib/server/firebaseAdminFirestore';
import { sendEmail } from '@/lib/server/mail';
import { generateOrderStatusUpdateEmailHtml } from '@/lib/server/storeMailTemplates';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    await requireAdmin(user);

    // Fetch all store orders
    const snapshot = await adminDb
      .collection('abjeeStoreOrders')
      .get();

    const orders = snapshot.docs
      .map((doc) => ({
        id: doc.id,
        ...doc.data() as Record<string, any>,
      }))
      .sort((a: any, b: any) => {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return dateB - dateA;
      });

    return ok(orders);
  } catch (error: any) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }
    return fail(error?.message || 'Failed to fetch store orders', 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    await requireAdmin(user);

    const body = await req.json().catch(() => ({}));
    const { orderId, status } = body;

    if (!orderId || !status) {
      return fail('Order ID and status are required.', 400);
    }

    const orderRef = adminDb.collection('abjeeStoreOrders').doc(orderId);
    const orderSnap = await orderRef.get();

    if (!orderSnap.exists) {
      return fail('Order not found.', 404);
    }

    await orderRef.update({
      status,
      updatedAt: new Date().toISOString(),
    });

    const orderData = orderSnap.data() as Record<string, any>;
    const recipientEmail = String(orderData.delivery?.email || orderData.userEmail || '').trim();
    if (recipientEmail) {
      let subject = 'ABJee Store Order Status Update';
      let messageBody = `Hello ${orderData.delivery?.fullName || 'Traveler'},\n\nYour ABJee Store order status has been updated.\n\nOrder ID: ${orderId}\nNew Status: ${status}\n\nRegards,\nABjee Travel Team`;

      if (status === 'shipped') {
        subject = `Your ABJee Store Order has been Shipped!`;
        messageBody = `Hello ${orderData.delivery?.fullName || 'Traveler'},\n\nGood news! Your ABJee Store order has been shipped.\n\nOrder ID: ${orderId}\nStatus: Shipped\n\nDelivery Address:\n${orderData.delivery?.addressLine1 || ''}\n${orderData.delivery?.addressLine2 || ''}\n${orderData.delivery?.city || ''}, ${orderData.delivery?.state || ''} ${orderData.delivery?.postalCode || ''}\n${orderData.delivery?.country || ''}\n\nRegards,\nABjee Travel Team`;
      } else if (status === 'delivered') {
        subject = `Your ABJee Store Order has been Delivered!`;
        messageBody = `Hello ${orderData.delivery?.fullName || 'Traveler'},\n\nYour ABJee Store order has been delivered successfully. Thank you for shopping with us!\n\nOrder ID: ${orderId}\nStatus: Delivered\n\nRegards,\nABjee Travel Team`;
      } else if (status === 'cancelled') {
        subject = `Your ABJee Store Order has been Cancelled`;
        messageBody = `Hello ${orderData.delivery?.fullName || 'Traveler'},\n\nYour ABJee Store order has been cancelled.\n\nOrder ID: ${orderId}\nStatus: Cancelled\n\nIf you have any questions or did not request this, please contact support.\n\nRegards,\nABjee Travel Team`;
      }

      try {
        const emailHtml = generateOrderStatusUpdateEmailHtml({
          ...orderData,
          id: orderId,
        }, status);

        await sendEmail({
          to: recipientEmail,
          subject,
          text: messageBody,
          html: emailHtml,
        });
      } catch (mailErr) {
        console.error('[AdminOrders] Failed to send order status update email:', mailErr);
      }
    }

    return ok({ success: true, message: `Order status updated to ${status}.` });
  } catch (error: any) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }
    return fail(error?.message || 'Failed to update order status', 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    await requireAdmin(user);

    const { searchParams } = new URL(req.url);
    const orderId = searchParams.get('orderId');

    if (!orderId) {
      return fail('Order ID is required.', 400);
    }

    const orderRef = adminDb.collection('abjeeStoreOrders').doc(orderId);
    const orderSnap = await orderRef.get();

    if (!orderSnap.exists) {
      return fail('Order not found.', 404);
    }

    await orderRef.delete();

    return ok({ success: true, message: 'Order deleted successfully.' });
  } catch (error: any) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }
    return fail(error?.message || 'Failed to delete order', 500);
  }
}
