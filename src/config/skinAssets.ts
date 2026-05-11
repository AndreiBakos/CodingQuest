export const SKIN_ASSETS: Record<string, any> = {
  skin_mascot_1: require('../../assets/skins/mascot_skin_1.png'),
  skin_mascot_2: require('../../assets/skins/mascot_skin_2.png'),
  skin_mascot_3: require('../../assets/skins/mascot_skin_3.png'),
};

export const getSkinAsset = (skinId?: string | null) => {
  if (!skinId) return null;
  return SKIN_ASSETS[skinId] ?? null;
};
