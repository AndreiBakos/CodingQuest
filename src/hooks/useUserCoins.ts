import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { getUserProfile } from '../services/firestoreService';
import { useAuth } from '../services/AuthContext';

export const useUserCoins = () => {
  const { user } = useAuth();
  const [coins, setCoins] = useState(0);
  const [loadingCoins, setLoadingCoins] = useState(false);

  const refreshCoins = useCallback(async () => {
    if (!user) {
      setCoins(0);
      return;
    }

    try {
      setLoadingCoins(true);
      const profile = await getUserProfile(user.uid);
      setCoins(profile?.coins ?? 0);
    } catch (err) {
      console.error('Failed to load user coins', err);
    } finally {
      setLoadingCoins(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      const load = async () => {
        if (!user) {
          if (isActive) setCoins(0);
          return;
        }

        try {
          setLoadingCoins(true);
          const profile = await getUserProfile(user.uid);
          if (isActive) setCoins(profile?.coins ?? 0);
        } catch (err) {
          console.error('Failed to load user coins', err);
          if (isActive) setCoins(0);
        } finally {
          if (isActive) setLoadingCoins(false);
        }
      };

      load();
      return () => {
        isActive = false;
      };
    }, [user]),
  );

  return { coins, loadingCoins, refreshCoins };
};

export default useUserCoins;
