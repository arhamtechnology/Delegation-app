import React, { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { View, ActivityIndicator, StyleSheet, Text } from 'react-native';
import { Button } from '@/components/ui/Button';
import { colors, spacing } from '@/styles/colors';

export default function Index() {
  const router = useRouter();
  const { user, loading, notificationPermission, sessionRestoreFailed, refreshSession } = useAuth();

  useEffect(() => {
    if (!loading && !sessionRestoreFailed) {
      if (user) {
        // Check if notification permission is granted
        if (notificationPermission && !notificationPermission.granted) {
          router.replace('/notification-permission');
        } else {
          router.replace('/(tabs)');
        }
      } else {
        router.replace('/(auth)/login');
      }
    }
  }, [user, loading, notificationPermission, sessionRestoreFailed, router]);

  return (
    <View style={styles.container}>
      {sessionRestoreFailed && !loading ? (
        <>
          <Text style={styles.message}>Could not restore your workspace session.</Text>
          <Button onPress={refreshSession}>Retry</Button>
        </>
      ) : (
        <ActivityIndicator size="large" color={colors.brand} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.canvas,
    padding: spacing.lg,
    gap: spacing.md,
  },
  message: { color: colors.foreground, textAlign: 'center' },
});