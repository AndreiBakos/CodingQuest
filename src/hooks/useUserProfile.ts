import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { firestore } from '../config/firebase';
import { mapUserProfile } from '../services/firestoreService';
import { UserProfile } from '../types/models';
import { isProfileComplete } from '../utils/profile';

type UseUserProfileResult = {
  profile: UserProfile | null;
  loading: boolean;
  error: Error | null;
  isComplete: boolean;
};

export const useUserProfile = (userId?: string | null): UseUserProfileResult => {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(userId));
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const profileRef = doc(firestore, 'users', userId);
    const unsubscribe = onSnapshot(
      profileRef,
      (snapshot) => {
        if (!snapshot.exists()) {
          setProfile(null);
          setLoading(false);
          return;
        }

        setProfile(mapUserProfile(snapshot.id, snapshot.data()));
        setLoading(false);
      },
      (err) => {
        console.error('Failed to subscribe to user profile', err);
        setError(err instanceof Error ? err : new Error('Failed to load profile'));
        setProfile(null);
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, [userId]);

  return {
    profile,
    loading,
    error,
    isComplete: isProfileComplete(profile),
  };
};

export default useUserProfile;
