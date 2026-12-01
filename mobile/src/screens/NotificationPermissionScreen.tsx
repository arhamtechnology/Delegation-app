import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Platform,
  Linking,
  Alert,
} from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { notificationService, NotificationPermissionStatus } from '../lib/notifications';
import { BrandLogo } from '../components/BrandLogo';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Icon } from '../components/Icons';
import { colors, spacing, borderRadius, shadows, fontSize, fontWeight } from '../styles/colors';
import { cn } from '../utils/cn';

export default function NotificationPermissionScreen() {
  const router = useRouter();
  const { loading, requestNotificationPermission, user, signOut, sessionRestoreFailed } = useAuth();
  const [checking, setChecking] = useState(true);
  const [permissionStatus, setPermissionStatus] = useState<NotificationPermissionStatus | null>(null);
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    checkPermission();
  }, []);

  const checkPermission = async () => {
    const perm = await notificationService.getPermissions();
    setPermissionStatus(perm);
    setChecking(false);
  };

  const handleRequestPermission = async () => {
    setRequesting(true);
    const perm = await requestNotificationPermission();
    setPermissionStatus(perm);
    setRequesting(false);
    
    if (perm.granted) {
      router.replace('/(tabs)');
    } else if (!perm.canAskAgain) {
      // User denied permanently, show settings alert
      Alert.alert(
        'Notification Permission Required',
        'Delegation requires notifications to keep you updated on tasks. Please enable notifications in your device settings.',
        [
          { text: 'Cancel', style: 'cancel' },
          { 
            text: 'Open Settings', 
            onPress: () => Linking.openSettings() 
          },
        ]
      );
    }
  };

  if (!loading && !user) return <Redirect href={sessionRestoreFailed ? "/" : "/(auth)/login"} />;

  if (loading || checking) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }

  const isGranted = permissionStatus?.granted ?? false;

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        {/* Brand Logo */}
        <View style={styles.logoSection}>
          <BrandLogo subtitle="Task delegation & follow-up" markSize={28} badgeSize={48} />
        </View>

        {/* Main Card */}
        <Card variant="default" style={styles.mainCard}>
          <View style={styles.cardContent}>
            {/* Icon */}
            <View style={styles.iconWrapper}>
              <Icon name={isGranted ? 'checkCircle' : 'bell'} size={48} color={isGranted ? colors.success : colors.brand} />
            </View>

            {/* Title */}
            <Text style={styles.title}>
              {isGranted ? 'Notifications Enabled' : 'Enable Notifications'}
            </Text>

            {/* Description */}
            <Text style={styles.description}>
              {isGranted
                ? 'You\'re all set! You\'ll receive timely updates about your tasks.'
                : 'Delegation needs notification permission to send you important task updates:'}
            </Text>

            {/* Feature List */}
            {!isGranted && (
              <View style={styles.featureList}>
                {features.map((feature) => (
                  <View key={feature.title} style={styles.featureItem}>
                    <View style={styles.featureIcon}>
                      <Icon name={feature.icon} size={18} color={colors.brand} />
                    </View>
                    <View style={styles.featureText}>
                      <Text style={styles.featureTitle}>{feature.title}</Text>
                      <Text style={styles.featureDesc}>{feature.description}</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* Mandatory Notice */}
            {!isGranted && (
              <View style={styles.mandatoryNotice}>
                <Icon name="shield" size={16} color={colors.warning} />
                <Text style={styles.mandatoryText}>
                  This permission is required to use the app. You can change this later in device settings.
                </Text>
              </View>
            )}

            {/* Action Button */}
            <Button
              variant={isGranted ? 'primary' : 'primary'}
              fullWidth
              size="lg"
              onPress={isGranted ? undefined : handleRequestPermission}
              disabled={isGranted || requesting}
              style={styles.actionButton}
            >
              {requesting ? (
                <>
                  <ActivityIndicator size="small" color={colors.primaryForeground} />
                  <Text style={{ marginLeft: 8 }}>Requesting...</Text>
                </>
              ) : isGranted ? (
                'Continue to App'
              ) : (
                'Allow Notifications'
              )}
            </Button>

            {/* Secondary Action */}
            {!isGranted && permissionStatus?.status === 'denied' && (
              <Button
                variant="outline"
                fullWidth
                size="md"
                onPress={() => Linking.openSettings()}
                style={styles.settingsButton}
              >
                <Icon name="settings" size={16} />
                <Text>Open Settings</Text>
              </Button>
            )}

            {/* Skip/Logout */}
            {!isGranted && (
              <Text style={styles.skipText} onPress={() => signOut().catch(() => Alert.alert('Sign-out failed', 'Please try again.'))}>
                Not {user?.name}? Sign out
              </Text>
            )}
          </View>
        </Card>

        {/* Version */}
        <Text style={styles.versionText}>Delegation v1.0.0</Text>
      </View>
    </View>
  );
}

const features = [
  {
    title: 'Task ETA Reminders',
    description: 'Get notified at 5:30 PM for tasks due today',
    icon: 'clock',
  },
  {
    title: '5-Minute Warning',
    description: 'Alert before a task deadline approaches',
    icon: 'bell',
  },
  {
    title: 'Overdue Alerts',
    description: 'Know immediately when a task is past due',
    icon: 'warning',
  },
];

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
    justifyContent: 'center',
  },
  logoSection: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  mainCard: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  cardContent: {
    alignItems: 'center',
    padding: spacing.xl,
    gap: spacing.lg,
  },
  iconWrapper: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: '600',
    color: colors.foreground,
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  description: {
    fontSize: fontSize.base,
    color: colors.mutedForeground,
    textAlign: 'center',
    lineHeight: fontSize.base * 1.6,
  },
  featureList: {
    width: '100%',
    gap: spacing.md,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surfaceSoft,
    borderRadius: borderRadius.md,
  },
  featureIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureText: {
    flex: 1,
  },
  featureTitle: {
    fontSize: fontSize.base,
    fontWeight: '600',
    color: colors.foreground,
  },
  featureDesc: {
    fontSize: fontSize.sm,
    color: colors.mutedForeground,
    marginTop: 2,
  },
  mandatoryNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.warningSoft,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.warning,
  },
  mandatoryText: {
    fontSize: fontSize.sm,
    color: colors.warning,
    fontWeight: '500',
    flex: 1,
  },
  actionButton: {
    marginTop: spacing.sm,
  },
  settingsButton: {
    marginTop: spacing.sm,
  },
  skipText: {
    marginTop: spacing.lg,
    fontSize: fontSize.sm,
    color: colors.brand,
    textAlign: 'center',
    fontWeight: '500',
  },
  versionText: {
    marginTop: spacing.xl,
    textAlign: 'center',
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.canvas,
  },
});