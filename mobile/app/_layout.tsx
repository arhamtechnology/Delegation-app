import React from 'react';
import { Stack } from 'expo-router';
import { Providers } from '@/providers';
import * as SplashScreen from 'expo-splash-screen';

// Prevent the splash screen from auto-hiding before we're ready
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <Providers>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'none',
        }}
      >
        <Stack.Screen name="(auth)" options={{ presentation: 'modal' }} />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="notification-permission" options={{ presentation: 'modal' }} />
        <Stack.Screen name="task-detail" />
        <Stack.Screen name="checklist-detail" />
      </Stack>
    </Providers>
  );
}
