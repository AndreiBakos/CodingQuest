import { getCosmetics } from './cosmeticsCatalog';
import { Cosmetic } from '../types/models';

const rarityOrder: Array<'common' | 'rare' | 'epic'> = ['common', 'rare', 'epic'];

const buildMissionOrder = (cosmetics: Cosmetic[]) =>
  rarityOrder.flatMap((rarity) =>
    cosmetics.filter((cosmetic) => cosmetic.rarity === rarity).map((cosmetic) => cosmetic.id),
  );

export const getNextMissionCosmeticId = (
  ownedCosmeticIds: string[],
  cosmetics: Cosmetic[] = getCosmetics(),
): string | null => {
  const missionOrder = buildMissionOrder(cosmetics);
  const owned = new Set(ownedCosmeticIds);
  for (const cosmeticId of missionOrder) {
    if (!owned.has(cosmeticId)) return cosmeticId;
  }
  return null;
};
