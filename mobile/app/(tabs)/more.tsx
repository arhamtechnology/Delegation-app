import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Switch,
  Alert,
  Linking,
  Platform,
} from 'react-native';
import { useAuth } from '@/context/AuthContext';
import { notificationService, NotificationPermissionStatus } from '@/lib/notifications';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/Icons';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { colors, spacing, borderRadius, shadows, fontSize, fontWeight } from '@/styles/colors';

export default function MoreScreen({ navigation }: any) {
  const { user, signOut, notificationPermission, requestNotificationPermission } = useAuth();
  const [pushEnabled, setPushEnabled] = React.useState(notificationPermission?.granted ?? false);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (notificationPermission) {
      setPushEnabled(notificationPermission.granted);
    }
  }, [notificationPermission]);

  const handlePushToggle = async (enabled: boolean) => {
    if (enabled) {
      setLoading(true);
      const perm = await requestNotificationPermission();
      setPushEnabled(perm.granted);
      setLoading(false);
      
      if (!perm.granted && !perm.canAskAgain) {
        Alert.alert(
          'Permission Required',
          'Notifications are required for this app. Please enable them in Settings.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings() },
          ]
        );
      }
    } else {
      // User wants to disable - show confirmation
      Alert.alert(
        'Disable Notifications?',
        'You won\'t receive task reminders and updates. This is not recommended.',
        [
          { text: 'Keep Enabled', style: 'cancel', onPress: () => setPushEnabled(true) },
          { text: 'Disable', style: 'destructive', onPress: () => setPushEnabled(false) },
        ]
      );
    }
  };

  const handleSignOut = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: () => signOut().catch(() => Alert.alert('Sign-out failed', 'Please try again.')),
        },
      ]
    );
  };

  return (
    <ScrollView
      style={styles.scrollView}
      contentContainerStyle={styles.scrollContent}
    >
      {/* Profile Section */}
      <View style={styles.profileSection}>
        <Avatar name={user?.name} size="xl" />
        <Text style={styles.profileName}>{user?.name}</Text>
        <Text style={styles.profileRole}>{user?.role?.replace('_', ' ').toUpperCase()}</Text>
        <Text style={styles.profileEmail}>{user?.email}</Text>
      </View>

      {/* Settings Sections */}
      <Card variant="default" style={styles.settingsCard}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Notifications</Text>
        </View>
        
        <View style={styles.settingRow}>
          <View style={styles.settingLeft}>
            <View style={styles.settingIconWrapper}>
              <Icon name="bell" size={22} color={colors.brand} />
            </View>
            <View style={styles.settingText}>
              <Text style={styles.settingTitle}>Push Notifications</Text>
              <Text style={styles.settingSubtitle}>
                Receive task reminders and updates
              </Text>
            </View>
          </View>
          <Switch
            value={pushEnabled}
            onValueChange={handlePushToggle}
            disabled={loading}
            thumbColor={pushEnabled ? colors.brand : colors.border}
            trackColor={{ false: colors.border, true: colors.brandSoft }}
          />
        </View>

        <View style={styles.settingRow}>
          <View style={styles.settingLeft}>
            <View style={styles.settingIconWrapper}>
              <Icon name="clock" size={22} color={colors.warning} />
            </View>
            <View style={styles.settingText}>
              <Text style={styles.settingTitle}>Task ETA Reminders</Text>
              <Text style={styles.settingSubtitle}>
                Get notified at 5:30 PM for tasks due today
              </Text>
            </View>
          </View>
          <Icon name="chevronRight" size={20} color={colors.mutedForeground} />
        </View>

        <View style={styles.settingRow}>
          <View style={styles.settingLeft}>
            <View style={styles.settingIconWrapper}>
              <Icon name="alert-circle" size={22} color={colors.destructive} />
            </View>
            <View style={styles.settingText}>
              <Text style={styles.settingTitle}>Overdue Alerts</Text>
              <Text style={styles.settingSubtitle}>
                Notified 5 minutes after a task is past due
              </Text>
            </View>
          </View>
          <Icon name="chevronRight" size={20} color={colors.mutedForeground} />
        </View>
      </Card>

      {/* Sign Out */}
      <View style={styles.signOutSection}>
        <Button
          variant="destructive"
          fullWidth
          size="md"
          onPress={handleSignOut}
          leftIcon={<Icon name="logOut" size={20} color={colors.destructiveForeground} />}
        >
          Sign Out
        </Button>
      </View>

      {/* Version */}
      <Text style={styles.versionText}>Delegation v1.0.0</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  scrollContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  profileSection: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  profileName: {
    fontSize: 22,
    fontWeight: '600',
    color: colors.foreground,
  },
  profileRole: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.brand,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  profileEmail: {
    fontSize: fontSize.sm,
    color: colors.mutedForeground,
  },
  settingsCard: {
    borderRadius: borderRadius.lg,
  },
  sectionHeader: {
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    fontSize: fontSize.base,
    fontWeight: '600',
    color: colors.foreground,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
    minWidth: 0,
  },
  settingIconWrapper: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  settingText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  settingTitle: {
    fontSize: fontSize.base,
    fontWeight: '500',
    color: colors.foreground,
  },
  settingSubtitle: {
    fontSize: fontSize.sm,
    color: colors.mutedForeground,
  },
  signOutSection: {
    paddingTop: spacing.md,
  },
  versionText: {
    textAlign: 'center',
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: spacing.xl,
  },
});