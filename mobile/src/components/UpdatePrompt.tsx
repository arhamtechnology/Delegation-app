import { useEffect, useRef } from 'react';
import { Alert, AppState } from 'react-native';
import * as Updates from 'expo-updates';

function offerRestart(message: string) {
  Alert.alert('Update ready', message, [
    {
      text: 'Restart now',
      onPress: () => {
        void Updates.reloadAsync().catch(() => offerRestart('The app could not restart. Please try again.'));
      },
    },
  ], { cancelable: false });
}

export function UpdatePrompt() {
  const { isUpdatePending, isChecking, isDownloading } = Updates.useUpdates();
  const shown = useRef(false);
  const requestInFlight = useRef(false);

  useEffect(() => {
    if (!Updates.isEnabled) return;

    function showPendingUpdate() {
      if (!isUpdatePending || shown.current) return;
      shown.current = true;
      offerRestart('Restart to apply the update.');
    }

    if (AppState.currentState === 'active') showPendingUpdate();

    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      if (isUpdatePending) {
        showPendingUpdate();
        return;
      }
      if (isChecking || isDownloading || requestInFlight.current) return;

      requestInFlight.current = true;
      void Updates.checkForUpdateAsync()
        .then((result) => result.isAvailable ? Updates.fetchUpdateAsync() : undefined)
        .catch((error) => console.warn('Update check failed:', error))
        .finally(() => { requestInFlight.current = false; });
    });

    return () => subscription.remove();
  }, [isUpdatePending, isChecking, isDownloading]);

  return null;
}
