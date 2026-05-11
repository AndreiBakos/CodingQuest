import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  COSMETICS,
  getCosmetic,
  getCosmetics,
  getCosmeticsCacheSource,
  getLocalCosmetic,
  setCosmeticsCache,
} from '../config/cosmeticsCatalog';
import { firestore } from '../config/firebase';
import { Cosmetic, CosmeticType } from '../types/models';

const COSMETICS_COLLECTION = 'cosmetics';

/**
 * Resolves published content from Firestore document data.
 * Priority:
 * 1. If publishedSnapshot exists, use it (even if status is "draft") - shows last published version
 * 2. If status is "published", use current data
 * 3. Otherwise, return null (don't show unpublished content)
 */
const resolvePublishedContent = (data: any): any | null => {
  if (!data || data.archived === true) return null;
  
  // Priority 1: Use publishedSnapshot if it exists (preserves last published version even when draft)
  if (data.publishedSnapshot && typeof data.publishedSnapshot === 'object' && data.publishedSnapshot !== null) {
    return data.publishedSnapshot;
  }
  
  // Priority 2: Use current data if status is "published"
  if (typeof data.status === 'string' && data.status.toLowerCase() === 'published') {
    return data;
  }
  
  // Priority 3: Don't show unpublished content without a snapshot
  return null;
};

const normalizeType = (value: any, fallback?: CosmeticType): CosmeticType => {
  if (
    value === 'badge' ||
    value === 'border' ||
    value === 'mascotSkin' ||
    value === 'consoleTheme' ||
    value === 'emote'
  ) {
    return value;
  }
  return fallback ?? 'badge';
};

const normalizeRarity = (
  value: any,
  fallback?: Cosmetic['rarity'],
): Cosmetic['rarity'] => {
  if (value === 'common' || value === 'rare' || value === 'epic') return value;
  return fallback ?? 'common';
};

const normalizePreview = (
  value: any,
  fallback?: Cosmetic['preview'],
): Cosmetic['preview'] => {
  if (value && typeof value === 'object') {
    const kind = value.kind;
    const val = value.value;
    if (
      (kind === 'emoji' || kind === 'gradient' || kind === 'icon') &&
      typeof val === 'string' &&
      val.trim().length > 0
    ) {
      return { kind, value: val };
    }
  }
  if (fallback) return fallback;
  return { kind: 'emoji', value: '✨' };
};

const normalizeCosmetic = (id: string, data: any): Cosmetic => {
  const fallback = getLocalCosmetic(id);
  return {
    id,
    type: normalizeType(data?.type, fallback?.type),
    name:
      typeof data?.name === 'string' && data.name.trim().length > 0
        ? data.name
        : fallback?.name ?? 'Cosmetic',
    description:
      typeof data?.description === 'string'
        ? data.description
        : fallback?.description ?? '',
    rarity: normalizeRarity(data?.rarity, fallback?.rarity),
    preview: normalizePreview(data?.preview, fallback?.preview),
    metadata: data?.metadata ?? undefined,
  };
};

const sortCosmetics = (items: Cosmetic[]) => {
  const rarityOrder: Record<Cosmetic['rarity'], number> = {
    common: 0,
    rare: 1,
    epic: 2,
  };
  return [...items].sort((a, b) => {
    const diff = rarityOrder[a.rarity] - rarityOrder[b.rarity];
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name);
  });
};

export const fetchCosmeticsCatalog = async (): Promise<Cosmetic[]> => {
  try {
    const snap = await getDocs(
      query(collection(firestore, COSMETICS_COLLECTION), orderBy('updatedAt', 'desc')),
    );
    if (snap.empty) {
      console.warn('No cosmetics found in Firestore; using local catalog.');
      setCosmeticsCache(COSMETICS, 'seed');
      return COSMETICS;
    }
    const items = snap.docs.flatMap((docSnap) => {
      const rawData = docSnap.data();
      const data = resolvePublishedContent(rawData);
      if (!data) {
        // Log why cosmetic was filtered out for debugging
        const status = rawData.status || 'unknown';
        const hasSnapshot = !!rawData.publishedSnapshot;
        console.debug(`Cosmetic ${docSnap.id} filtered out - status: ${status}, hasSnapshot: ${hasSnapshot}, archived: ${rawData.archived}`);
        return [];
      }
      return [normalizeCosmetic(docSnap.id, data)];
    });
    const sorted = sortCosmetics(items);
    console.log(`Loaded ${sorted.length} cosmetics from ${snap.docs.length} total documents`);
    setCosmeticsCache(sorted, 'remote');
    return sorted;
  } catch (error) {
    console.error('Failed to fetch cosmetics catalog', error);
    return getCosmetics();
  }
};

export const fetchCosmeticById = async (id: string): Promise<Cosmetic | null> => {
  if (!id) return null;
  const cacheSource = getCosmeticsCacheSource();
  if (cacheSource) {
    return getCosmetic(id) ?? null;
  }

  const ref = doc(firestore, COSMETICS_COLLECTION, id);
  const snap = await getDoc(ref);

  if (!snap.exists()) {
    const collectionSnap = await getDocs(
      query(collection(firestore, COSMETICS_COLLECTION), limit(1)),
    );
    if (collectionSnap.empty) {
      console.warn('No cosmetics found in Firestore; using local catalog for lookup.');
      return getLocalCosmetic(id) ?? null;
    }
    return null;
  }

  const data = resolvePublishedContent(snap.data());
  if (!data) return null;
  return normalizeCosmetic(id, data);
};
