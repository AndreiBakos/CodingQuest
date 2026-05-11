import { ImageSourcePropType } from 'react-native';
import { AvatarKey } from '../types/models';

export const AVATAR_KEYS: AvatarKey[] = [
  'byte_avatar_01',
  'byte_avatar_02',
  'byte_avatar_03',
  'byte_avatar_04',
  'byte_avatar_05',
  'byte_avatar_06',
  'byte_avatar_07',
  'byte_avatar_08',
];

export const AVATAR_IMAGES: Record<AvatarKey, ImageSourcePropType> = {
  byte_avatar_01: require('../../assets/avatars/byte_avatar_01.png'),
  byte_avatar_02: require('../../assets/avatars/byte_avatar_02.png'),
  byte_avatar_03: require('../../assets/avatars/byte_avatar_03.png'),
  byte_avatar_04: require('../../assets/avatars/byte_avatar_04.png'),
  byte_avatar_05: require('../../assets/avatars/byte_avatar_05.png'),
  byte_avatar_06: require('../../assets/avatars/byte_avatar_06.png'),
  byte_avatar_07: require('../../assets/avatars/byte_avatar_07.png'),
  byte_avatar_08: require('../../assets/avatars/byte_avatar_08.png'),
};

export const getAvatarSource = (key?: AvatarKey | null): ImageSourcePropType | null => {
  if (!key) return null;
  return AVATAR_IMAGES[key] ?? null;
};
