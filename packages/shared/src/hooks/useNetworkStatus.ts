import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';

export const useNetworkStatus = () => {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    const readState = (isConnected?: boolean | null, isInternetReachable?: boolean | null) => {
      setIsOffline(isConnected === false || isInternetReachable === false);
    };

    NetInfo.fetch()
      .then((state) => readState(state.isConnected, state.isInternetReachable))
      .catch(() => undefined);

    return NetInfo.addEventListener((state) => {
      readState(state.isConnected, state.isInternetReachable);
    });
  }, []);

  return { isOffline };
};
