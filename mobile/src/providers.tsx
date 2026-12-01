import React, { createContext, useContext, useEffect } from 'react';
import { useLastNotificationResponse } from 'expo-notifications';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext';
import { UpdatePrompt } from './components/UpdatePrompt';
import * as SplashScreen from 'expo-splash-screen';
import { View, StyleSheet } from 'react-native';
import { colors } from './styles/colors';

// Create a client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const NotificationResponseContext = createContext<ReturnType<typeof useLastNotificationResponse>>(undefined);

export function useNotificationResponse() {
  return useContext(NotificationResponseContext);
}

export function Providers({ children }: { children: React.ReactNode }) {
  const notificationResponse = useLastNotificationResponse();
  useEffect(() => {
    // Hide splash screen after providers are ready
    SplashScreen.hideAsync();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <NotificationResponseContext.Provider value={notificationResponse}>
          <View style={styles.container}>
            {children}
            <UpdatePrompt />
          </View>
        </NotificationResponseContext.Provider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
});