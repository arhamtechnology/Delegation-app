import React, { useEffect, useState } from 'react';
import {
  Alert,
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { markNotificationRead, notificationDestination } from '@/lib/notification-links';
import { useAuth } from '@/context/AuthContext';
import { supabase, Notification } from '@/lib/supabase';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/Icons';
import { Button } from '@/components/ui/Button';
import { colors, spacing, borderRadius, shadows, fontSize, fontWeight } from '@/styles/colors';
import { formatDateTime, relativeTime } from '@/utils/dateUtils';
import { eventEmitter, AppEvents } from '@/utils/eventEmitter';

type NotificationTab = 'all' | 'unread';

export default function NotificationsScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<NotificationTab>('all');

  useEffect(() => {
    loadNotifications();
    
    // Listen for notification changes
    const handleNotificationsChanged = () => {
      loadNotifications();
    };
    
    eventEmitter.addEventListener(AppEvents.NOTIFICATIONS_CHANGED, handleNotificationsChanged);
    eventEmitter.addEventListener(AppEvents.WORK_CHANGED, handleNotificationsChanged);
    
    return () => {
      eventEmitter.removeEventListener(AppEvents.WORK_CHANGED, handleNotificationsChanged);
      eventEmitter.removeEventListener(AppEvents.NOTIFICATIONS_CHANGED, handleNotificationsChanged);
    };
  }, [activeTab, user?.id]);

  const loadNotifications = async () => {
    if (!user) return;
    
    try {
      let query = supabase
        .from('notifications')
        .select('*')
        .eq('recipient_employee_id', user.id)
        .order('created_at', { ascending: false });

      if (activeTab === 'unread') {
        query = query.is('read_at', null);
      }

      const { data, error } = await query.limit(50);
      if (error) throw error;
      setNotifications(data || []);
    } catch (error) {
      console.error('Failed to load notifications:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadNotifications();
  };

  const openNotification = (notification: Notification) => {
    const destination = notificationDestination({
      taskId: notification.task_id,
      entityType: notification.entity_type,
      entityId: notification.entity_id,
    });
    if (destination) router.push(destination);
    if (!notification.read_at && user) {
      void markNotificationRead(notification.id, user.id).catch(console.warn);
    }
  };

  const markAllAsRead = async () => {
    if (!user) return;

    try {
      // Every unread one, not only the 50 on screen: otherwise older ones take their place.
      const { error } = await supabase
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('recipient_employee_id', user.id)
        .is('read_at', null);
      if (error) throw error;

      eventEmitter.dispatchEvent(AppEvents.NOTIFICATIONS_CHANGED);
    } catch (error) {
      console.error('Failed to mark all as read:', error);
      Alert.alert('Could not mark all as read', 'Check your connection and try again.');
    }
  };

  const getNotificationIcon = (kind: string) => {
    if (kind.endsWith('overdue')) return { icon: 'warning', color: colors.destructive, bg: colors.errorSoft };
    if (kind.endsWith('due_soon')) return { icon: 'clock', color: colors.warning, bg: colors.warningSoft };
    if (kind.endsWith('completed')) return { icon: 'checkCircle', color: colors.success, bg: colors.successSoft };
    if (kind === 'task_created') return { icon: 'clipboardCheck', color: colors.brand, bg: colors.brandSoft };
    if (kind.endsWith('_created')) return { icon: 'list', color: colors.brand, bg: colors.brandSoft };
    return { icon: 'bell', color: colors.brand, bg: colors.brandSoft };
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }

  const unreadCount = notifications.filter(n => !n.read_at).length;

  return (
    <ScrollView
      style={styles.scrollView}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.brand]} />
      }
      contentContainerStyle={styles.scrollContent}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>Notifications</Text>
          {unreadCount > 0 && (
            <Badge variant="brand" size="sm">{unreadCount} unread</Badge>
          )}
        </View>
        {unreadCount > 0 && (
          <TouchableOpacity style={styles.markAllButton} onPress={markAllAsRead}>
            <Text style={styles.markAllText}>Mark all read</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Tab Bar */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[
            styles.tab,
            activeTab === 'all' && styles.tabActive,
          ]}
          onPress={() => setActiveTab('all')}
        >
          <Text style={[
            styles.tabText,
            activeTab === 'all' && styles.tabTextActive,
          ]}>
            All
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.tab,
            activeTab === 'unread' && styles.tabActive,
          ]}
          onPress={() => setActiveTab('unread')}
        >
          <Text style={[
            styles.tabText,
            activeTab === 'unread' && styles.tabTextActive,
          ]}>
            Unread
          </Text>
          {unreadCount > 0 && (
            <View style={styles.tabBadge}>
              <Text style={styles.tabBadgeText}>{unreadCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* Notification List */}
      {notifications.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Card variant="soft" style={styles.emptyCard}>
            <View style={styles.emptyState}>
              <Icon name="bell" size={48} color={colors.mutedForeground} />
              <Text style={styles.emptyTitle}>No notifications</Text>
              <Text style={styles.emptyDesc}>
                {activeTab === 'unread' 
                  ? 'You\'re all caught up!'
                  : 'Notifications will appear here'}
              </Text>
            </View>
          </Card>
        </View>
      ) : (
        <View style={styles.notificationList}>
          {notifications.map((notification) => (
            <NotificationCard
              key={notification.id}
              notification={notification}
              iconInfo={getNotificationIcon(notification.kind)}
              onPress={() => openNotification(notification)}
            />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function NotificationCard({ notification, iconInfo, onPress }: any) {
  const isUnread = !notification.read_at;

  return (
    <TouchableOpacity
      style={[
        styles.notificationCard,
        isUnread && styles.notificationCardUnread,
      ]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <View style={styles.notificationContent}>
        <View style={[styles.notificationIcon, { backgroundColor: iconInfo.bg }]}>
          <Icon name={iconInfo.icon} size={20} color={iconInfo.color} />
        </View>
        <View style={styles.notificationCopy}>
          <View style={styles.notificationHeader}>
            <Text style={[
              styles.notificationTitle,
              isUnread && styles.notificationTitleUnread,
            ]}>
              {notification.title}
            </Text>
            <Text style={styles.notificationTime}>
              {relativeTime(notification.created_at)}
            </Text>
          </View>
          <Text style={styles.notificationMessage} numberOfLines={2}>
            {notification.body}
          </Text>
        </View>
        {isUnread && (
          <View style={styles.unreadDot} />
        )}
      </View>
    </TouchableOpacity>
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.canvas,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '600',
    color: colors.foreground,
  },
  markAllButton: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  markAllText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.brand,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.muted,
    borderRadius: borderRadius.lg,
    padding: 4,
    marginHorizontal: spacing.md,
    gap: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  tabActive: {
    backgroundColor: colors.background,
    ...shadows.sm,
  },
  tabText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.mutedForeground,
  },
  tabTextActive: {
    color: colors.brand,
  },
  tabBadge: {
    paddingHorizontal: 5,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.primaryForeground,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xl,
  },
  emptyCard: {
    width: '100%',
    maxWidth: 400,
  },
  emptyState: {
    alignItems: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  emptyTitle: {
    fontSize: fontSize.lg,
    fontWeight: '600',
    color: colors.foreground,
  },
  emptyDesc: {
    fontSize: fontSize.base,
    color: colors.mutedForeground,
    textAlign: 'center',
  },
  notificationList: {
    gap: spacing.sm,
  },
  notificationCard: {
    padding: spacing.md,
    backgroundColor: colors.card,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  notificationCardUnread: {
    backgroundColor: '#f7f8ff',
    borderColor: colors.brandLine,
  },
  notificationContent: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  notificationIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  notificationCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  notificationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  notificationTitle: {
    fontSize: fontSize.base,
    fontWeight: '500',
    color: colors.foreground,
    flex: 1,
  },
  notificationTitleUnread: {
    fontWeight: '600',
  },
  notificationTime: {
    fontSize: fontSize.xs,
    color: colors.mutedForeground,
    flexShrink: 0,
    marginTop: 2,
  },
  notificationMessage: {
    fontSize: fontSize.sm,
    color: colors.mutedForeground,
    lineHeight: fontSize.sm * 1.5,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.brand,
    marginTop: 6,
    flexShrink: 0,
  },
});