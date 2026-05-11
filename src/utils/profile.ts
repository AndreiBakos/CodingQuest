import { AVATAR_KEYS } from '../config/avatars';
import { AvatarKey, UserProfile } from '../types/models';

export const normalizeUsername = (username?: string | null): string | null => {
  const trimmed = (username ?? '').trim();
  return trimmed.length ? trimmed : null;
};

export const resolveDisplayName = (params: {
  username?: string | null;
  firstName?: string;
  lastName?: string;
  fallback?: string | null;
}): string => {
  const username = normalizeUsername(params.username);
  if (username) return username;

  const firstName = (params.firstName ?? '').trim();
  const lastName = (params.lastName ?? '').trim();
  const fullName = [firstName, lastName].filter(Boolean).join(' ').trim();
  if (fullName.length) return fullName;

  return params.fallback?.trim()?.length ? params.fallback.trim() : 'Captain';
};

export const isValidAvatarKey = (key?: AvatarKey | null): key is AvatarKey => {
  return Boolean(key && AVATAR_KEYS.includes(key));
};

export const isProfileComplete = (profile?: UserProfile | null): boolean => {
  if (!profile) return false;
  return Boolean(
    profile.firstName?.trim() &&
    profile.lastName?.trim() &&
    isValidAvatarKey(profile.avatarKey),
  );
};
