import { ok, fail, withCacheHeaders } from '@/lib/server/http';
import { adminDb } from '@/lib/server/firebaseAdminFirestore';
import { CacheService } from '@/modules/cache/CacheService';
import type { AbjeeStoreItem } from '@/types/abjeeStore';

export const runtime = 'nodejs';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;

function normalizeStoreItem(id: string, value: Record<string, unknown>): AbjeeStoreItem {
  return {
    id,
    title: typeof value.title === 'string' ? value.title : '',
    description: typeof value.description === 'string' ? value.description : '',
    price: Number(value.price ?? 0),
    currency: typeof value.currency === 'string' && value.currency.trim() ? value.currency : 'INR',
    image2dUrl: typeof value.image2dUrl === 'string' ? value.image2dUrl : '',
    image3dUrl: typeof value.image3dUrl === 'string' ? value.image3dUrl : '',
    image3dFileName: typeof value.image3dFileName === 'string' ? value.image3dFileName : '',
    hasSizes: value.hasSizes !== false,
    isActive: value.isActive !== false,
    priority: Number.isFinite(Number(value.priority)) ? Number(value.priority) : 100,
    updatedAt: Number(value.updatedAt ?? 0) || undefined,
    createdAt: Number(value.createdAt ?? 0) || undefined,
  };
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const requestedLimit = Number(searchParams.get('limit') || DEFAULT_LIMIT);
    const limit = Number.isFinite(requestedLimit)
      ? Math.max(1, Math.min(MAX_LIMIT, Math.floor(requestedLimit)))
      : DEFAULT_LIMIT;

    const cacheKey = `api:abjee-store:limit:${limit}`;
    const rows = await CacheService.get(cacheKey, async () => {
      const snapshot = await adminDb
        .collection('abjee_store_items')
        .orderBy('priority', 'asc')
        .limit(limit)
        .get();

      return snapshot.docs
        .map((doc) => normalizeStoreItem(doc.id, doc.data()))
        .filter((item) => item.isActive && item.title.trim() && item.image2dUrl.trim());
    }, 300);

    return withCacheHeaders(ok(rows), 60, 300);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to fetch ABJee Store items';
    return fail(message, 500);
  }
}
