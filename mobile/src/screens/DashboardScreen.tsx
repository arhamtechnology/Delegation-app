import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { supabase, Task, Employee } from '../lib/supabase';
import { openChecklistStatuses, workspaceDayStartIso } from '../lib/checklists';
import { getFmsWorkItems, type FmsWorkItem } from '../lib/fms';
import { notificationService } from '../lib/notifications';
import { BrandLogo } from '../components/BrandLogo';
import { FmsFollowUp } from '../components/FmsFollowUp';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Avatar } from '../components/ui/Avatar';
import { Icon } from '../components/Icons';
import { colors, spacing, borderRadius, shadows, fontSize, fontWeight } from '../styles/colors';
import { formatDate, formatDateTime, relativeTime, getTaskStatus } from '../utils/dateUtils';
import { cn } from '../utils/cn';
import { eventEmitter, AppEvents } from '../utils/eventEmitter';

interface DashboardStats {
  pendingTasks: number;
  overdueTasks: number;
  completedToday: number;
  assignedChecklists: number;
}

export default function DashboardScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats>({
    pendingTasks: 0,
    overdueTasks: 0,
    completedToday: 0,
    assignedChecklists: 0,
  });
  const [recentTasks, setRecentTasks] = useState<Task[]>([]);
  const [fmsWork, setFmsWork] = useState<FmsWorkItem[]>([]);
  const [followUp, setFollowUp] = useState<FmsWorkItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    loadDashboardData();
    
    const handleWorkChanged = () => {
      loadDashboardData();
    };
    
    eventEmitter.addEventListener(AppEvents.NOTIFICATIONS_CHANGED, handleWorkChanged);
    
    eventEmitter.addEventListener(AppEvents.CHECKLIST_UPDATED, handleWorkChanged);
    eventEmitter.addEventListener(AppEvents.WORK_CHANGED, handleWorkChanged);
    return () => {
      eventEmitter.removeEventListener(AppEvents.WORK_CHANGED, handleWorkChanged);
      eventEmitter.removeEventListener(AppEvents.CHECKLIST_UPDATED, handleWorkChanged);
      eventEmitter.removeEventListener(AppEvents.NOTIFICATIONS_CHANGED, handleWorkChanged);
    };
  }, [user?.id]);

  const loadDashboardData = async () => {
    if (!user) return;
    
    try {
      // The 10 nearest open tasks for the list; the stats are counted on the server, so they are not capped by it.
      const nowIso = new Date().toISOString();
      const openTasks = () => supabase.from('tasks').select('id', { count: 'exact', head: true })
        .eq('assignee_id', user.id).not('status', 'in', '(closed,not_required)').is('completed_at', null);
      const [openList, pendingCount, overdueCount, doneTodayCount] = await Promise.all([
        supabase
          .from('tasks')
          .select(`
            *,
            assignee:employees!tasks_assignee_id_fkey(id, name, username)
          `)
          .eq('assignee_id', user.id)
          .not('status', 'in', '(closed,not_required)')
          .is('completed_at', null)
          .order('eta', { ascending: true })
          .limit(10),
        // As getTaskStatus: no ETA or an ETA still ahead is pending; a passed ETA is overdue.
        openTasks().or(`eta.is.null,eta.gte.${nowIso}`),
        openTasks().lt('eta', nowIso),
        supabase.from('tasks').select('id', { count: 'exact', head: true })
          .eq('assignee_id', user.id).gte('completed_at', workspaceDayStartIso()),
      ]);
      // Keep what is on screen when a refresh fails, instead of showing zeros and an empty list.
      for (const result of [openList, pendingCount, overdueCount, doneTodayCount]) if (result.error) throw result.error;

      const pendingTasks = pendingCount.count ?? 0;
      const overdueTasks = overdueCount.count ?? 0;
      const completedToday = doneTodayCount.count ?? 0;

      const fmsItems = await getFmsWorkItems(user.id);

      // Fetch assigned checklists
      const { count, error: checklistError } = await supabase
        .from('checklist_items')
        .select('id', { count: 'exact', head: true })
        .eq('employee_id', user.id)
        .in('status', openChecklistStatuses);
      if (checklistError) throw checklistError;

      setStats({
        pendingTasks,
        overdueTasks,
        completedToday,
        assignedChecklists: count ?? 0,
      });

      setRecentTasks(openList.data || []);
      setFmsWork(fmsItems);
    } catch (error) {
      console.error('Failed to load dashboard:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadDashboardData();
  };


  const getStatusColor = (status: string) => {
    switch (status) {
      case 'overdue': return colors.destructive;
      case 'completed': return colors.success;
      default: return colors.brand;
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'overdue': return 'Overdue';
      case 'completed': return 'Completed';
      default: return 'Pending';
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.brand} />
        <Text style={styles.loadingText}>Loading dashboard...</Text>
      </View>
    );
  }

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
          <View style={styles.greeting}>
            <Text style={styles.greetingText}>Good {getGreeting()}</Text>
            <Text style={styles.nameText}>{user?.name || 'User'}</Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.notificationButton}
            onPress={() => router.navigate('/notifications')}
          >
            <Icon name="bell" size={24} color={colors.foreground} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.profileButton}
            onPress={() => router.navigate('/more')}
          >
            <Avatar name={user?.name} size="md" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Stats Grid */}
      <View style={styles.statsGrid}>
        <StatCard
          title="Pending Tasks"
          value={stats.pendingTasks}
          icon="clipboard"
          tone="brand"
          onPress={() => router.navigate('/tasks')}
        />
        <StatCard
          title="Overdue"
          value={stats.overdueTasks}
          icon="warning"
          tone="red"
          onPress={() => router.navigate('/tasks')}
        />
        <StatCard
          title="Completed Today"
          value={stats.completedToday}
          icon="checkCircle"
          tone="green"
        />
        <StatCard
          title="Checklists"
          value={stats.assignedChecklists}
          icon="list"
          tone="blue"
          onPress={() => router.navigate('/checklists')}
        />
      </View>

      {/* Recent Tasks */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent Tasks</Text>
          <TouchableOpacity
            style={styles.viewAll}
            onPress={() => router.navigate('/tasks')}
          >
            <Text style={styles.viewAllText}>View all</Text>
            <Icon name="chevronRight" size={16} color={colors.brand} />
          </TouchableOpacity>
        </View>

        {recentTasks.length === 0 ? (
          <Card variant="soft" style={styles.emptyCard}>
            <View style={styles.emptyState}>
              <Icon name="inbox" size={32} color={colors.mutedForeground} />
              <Text style={styles.emptyTitle}>No tasks yet</Text>
              <Text style={styles.emptyDesc}>Tasks assigned to you will appear here</Text>
            </View>
          </Card>
        ) : (
          <View style={styles.taskList}>
            {recentTasks.map((task) => {
              const status = getTaskStatus(task);
              return (
                <TaskCard
                  key={task.id}
                  task={task}
                  status={status}
                  onPress={() => router.push({ pathname: '/task-detail', params: { taskId: task.id } })}
                />
              );
            })}
          </View>
        )}
      </View>

      {/* FMS Work: the ERP closes these steps; here the doer can move the deadline */}
      {fmsWork.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>FMS Work</Text>
          </View>
          <View style={styles.taskList}>
            {fmsWork.map((item) => (
              <TaskCard
                key={item.id}
                task={{ ...item, assignee: { name: item.moved ? `Moved from ${formatDateTime(item.originalDue)}` : 'Done in ERP' } }}
                status={getTaskStatus(item)}
                footer={item.status === 'pending' && (
                  <Button variant="outline" size="sm" onPress={() => setFollowUp(item)}>Follow up</Button>
                )}
              />
            ))}
          </View>
        </View>
      )}

      {followUp && (
        <FmsFollowUp item={followUp} onClose={() => setFollowUp(null)} onSaved={() => { setFollowUp(null); loadDashboardData(); }} />
      )}

      {/* Quick Actions */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Quick Actions</Text>
        <View style={styles.quickActions}>
          <QuickActionButton
            icon="list"
            label="My Checklists"
            onPress={() => router.navigate('/checklists')}
          />
          <QuickActionButton
            icon="bell"
            label="Notifications"
            onPress={() => router.navigate('/notifications')}
          />
          <QuickActionButton
            icon="user"
            label="Profile"
            onPress={() => router.navigate('/more')}
          />
        </View>
      </View>
    </ScrollView>
  );
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

// Stat Card Component
function StatCard({ title, value, icon, tone, onPress }: any) {
  const toneColors: any = {
    brand: colors.brand,
    blue: colors.chart2,
    green: colors.success,
    red: colors.destructive,
    orange: colors.warning,
    purple: colors.brand,
  };

  const bgColors: any = {
    brand: colors.brandSoft,
    blue: colors.infoSoft,
    green: colors.successSoft,
    red: colors.errorSoft,
    orange: colors.warningSoft,
    purple: colors.brandSoft,
  };

  return (
    <TouchableOpacity style={styles.statCard} onPress={onPress} activeOpacity={0.8}>
      <View style={[styles.statIcon, { backgroundColor: bgColors[tone] }]}>
        <Icon name={icon} size={22} color={toneColors[tone]} />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{title}</Text>
    </TouchableOpacity>
  );
}

// Task Card Component
function TaskCard({ task, status, onPress, footer }: any) {
  const statusColors: any = {
    pending: colors.brand,
    overdue: colors.destructive,
    completed: colors.success,
  };

  const statusLabels: any = {
    pending: 'Pending',
    overdue: 'Overdue',
    completed: 'Completed',
  };

  const priorityColors: any = {
    normal: colors.mutedForeground,
    high: colors.warning,
    critical: colors.destructive,
  };

  return (
    <TouchableOpacity style={styles.taskCard} onPress={onPress} disabled={!onPress} activeOpacity={0.8}>
      <View style={styles.taskCardMain}>
        <View style={[styles.taskCheck, { backgroundColor: status === 'completed' ? colors.successSoft : colors.muted }]}>
          <Icon 
            name={status === 'completed' ? 'checkCircle' : 'clipboard'} 
            size={18} 
            color={status === 'completed' ? colors.success : colors.mutedForeground} 
          />
        </View>
        <View style={styles.taskCopy}>
          <Text style={styles.taskTitle} numberOfLines={1}>{task.title}</Text>
          <View style={styles.taskSubline}>
            <Text style={styles.taskAssignee}>
              {task.assignee?.name || 'Unassigned'}
            </Text>
            <View style={styles.dotSeparator} />
            <Text style={styles.taskCategory}>{task.category || 'General'}</Text>
          </View>
        </View>
      </View>
      <View style={styles.taskMeta}>
        <Badge 
          variant={priorityColors[task.priority] === colors.destructive ? 'destructive' : 
                  priorityColors[task.priority] === colors.warning ? 'warning' : 'default'}
          size="sm"
        >
          {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)}
        </Badge>
        <Badge 
          variant={status === 'overdue' ? 'destructive' : status === 'completed' ? 'success' : 'brand'}
          size="sm"
        >
          {statusLabels[status]}
        </Badge>
        {task.eta && (
          <View style={[styles.dueDate, status === 'overdue' && styles.dueDateOverdue]}>
            <Icon name="calendar" size={14} color={status === 'overdue' ? colors.destructive : colors.mutedForeground} />
            <Text style={[styles.dueDateText, status === 'overdue' && styles.dueDateOverdueText]}>
              {task.kind === 'fms' ? formatDateTime(task.eta) : formatDate(task.eta)}
            </Text>
          </View>
        )}
      </View>
      {footer}
    </TouchableOpacity>
  );
}

// Quick Action Button
function QuickActionButton({ icon, label, onPress }: any) {
  return (
    <TouchableOpacity style={styles.quickAction} onPress={onPress} activeOpacity={0.8}>
      <View style={styles.quickActionIcon}>
        <Icon name={icon} size={22} color={colors.brand} />
      </View>
      <Text style={styles.quickActionLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

// Import ActivityIndicator
import { ActivityIndicator } from 'react-native';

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
    gap: spacing.md,
  },
  loadingText: {
    fontSize: fontSize.base,
    color: colors.mutedForeground,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  headerLeft: {
    flex: 1,
  },
  greeting: {
    gap: 2,
  },
  greetingText: {
    fontSize: fontSize.base,
    color: colors.mutedForeground,
  },
  nameText: {
    fontSize: 24,
    fontWeight: '600',
    color: colors.foreground,
    letterSpacing: -0.3,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  notificationButton: {
    padding: spacing.sm,
  },
  profileButton: {
    padding: 2,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
  },
  statCard: {
    // flex + % min/max + gap breaks Yoga wrapping; fixed % width gives a 2-column grid
    width: '47%',
    padding: spacing.lg,
    backgroundColor: colors.card,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    gap: spacing.sm,
    ...shadows.sm,
  },
  statIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.foreground,
  },
  statLabel: {
    fontSize: fontSize.sm,
    color: colors.mutedForeground,
    textAlign: 'center',
  },
  section: {
    paddingHorizontal: spacing.md,
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.foreground,
  },
  viewAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  viewAllText: {
    fontSize: fontSize.sm,
    color: colors.brand,
    fontWeight: '500',
  },
  emptyCard: {
    padding: spacing.xl,
  },
  emptyState: {
    alignItems: 'center',
    gap: spacing.sm,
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
  taskList: {
    gap: spacing.sm,
  },
  taskCard: {
    // badges sit under the title so long titles keep the full width
    flexDirection: 'column',
    alignItems: 'stretch',
    padding: spacing.md,
    backgroundColor: colors.card,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
    ...shadows.sm,
  },
  taskCardMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
    minWidth: 0,
  },
  taskCheck: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  taskCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  taskTitle: {
    fontSize: fontSize.base,
    fontWeight: '600',
    color: colors.foreground,
  },
  taskSubline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  taskAssignee: {
    fontSize: fontSize.sm,
    color: colors.mutedForeground,
  },
  dotSeparator: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
  },
  taskCategory: {
    fontSize: fontSize.sm,
    color: colors.mutedForeground,
  },
  taskMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
    paddingLeft: 36 + spacing.md,
  },
  dueDate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dueDateOverdue: {},
  dueDateText: {
    fontSize: fontSize.sm,
    color: colors.mutedForeground,
  },
  dueDateOverdueText: {
    color: colors.destructive,
    fontWeight: '600',
  },
  quickActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    justifyContent: 'space-between',
  },
  quickAction: {
    // flex + % min/max + gap breaks Yoga wrapping; fixed % width gives a 2-column grid
    width: '47%',
    padding: spacing.lg,
    backgroundColor: colors.card,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    gap: spacing.sm,
    ...shadows.sm,
  },
  quickActionIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickActionLabel: {
    fontSize: fontSize.sm,
    fontWeight: '500',
    color: colors.foreground,
    textAlign: 'center',
  },
});