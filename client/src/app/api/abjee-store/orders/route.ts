import { NextRequest } from 'next/server';
import { authenticateRequest, AuthError } from '@/lib/server/auth';
import { fail, ok } from '@/lib/server/http';
import { adminDb } from '@/lib/server/firebaseAdminFirestore';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const user = await authenticateRequest(req);
    
    // Fetch orders for this user
    const snapshot = await adminDb
      .collection('abjeeStoreOrders')
      .where('userId', '==', user.id)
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
      })
      .slice(0, 50);

    return ok(orders);
  } catch (error: any) {
    if (error instanceof AuthError) {
      return fail(error.message, error.status);
    }
    return fail(error?.message || 'Failed to fetch user orders', 500);
  }
}
