import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { supabase, Task } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/Icons';
import { colors, spacing, borderRadius, shadows, fontSize, fontWeight } from '@/styles/colors';
import { formatDate, getTaskStatus } from '@/utils/dateUtils';
import { cn } from '@/utils/cn';
import { AppEvents, eventEmitter } from '@/utils/eventEmitter';

type TaskFilter = 'all' | 'pending' | 'overdue' | 'completed';

export default function TasksScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<TaskFilter>('all');

  useEffect(() => {
    void loadTasks();
    const refresh = () => void loadTasks();
    eventEmitter.addEventListener(AppEvents.TASK_UPDATED, refresh);
    eventEmitter.addEventListener(AppEvents.WORK_CHANGED, refresh);
    return () => {
      eventEmitter.removeEventListener(AppEvents.TASK_UPDATED, refresh);
      eventEmitter.removeEventListener(AppEvents.WORK_CHANGED, refresh);
    };
  }, [filter, user?.id]);

  const loadTasks = async () => {
    if (!user) return;
    
    try {
      let query = supabase
        .from('tasks')
        .select(`
          *,
          half_day,
          assignee:employees!tasks_assignee_id_fkey(id, name, username)
        `)
        .eq('assignee_id', user.id)
        .order('eta', { ascending: true });

      if (filter !== 'all') {
        if (filter === 'completed') {
          query = query.or('status.in.(closed,not_required),completed_at.not.is.null');
        } else {
          // pending and overdue are both open tasks; filteredTasks splits them by eta
          query = query.not('status', 'in', '(closed,not_required)').is('completed_at', null);
        }
      }

      const { data, error } = await query.limit(50);
      if (error) throw error;
      setTasks(data || []);
    } catch (error) {
      console.error('Failed to load tasks:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadTasks();
  };

  const filteredTasks = tasks.filter(task => {
    const status = getTaskStatus(task);
    if (filter === 'all') return true;
    if (filter === 'overdue') return status === 'overdue';
    if (filter === 'completed') return status === 'completed';
    return status === 'pending' || status === 'half_day';
  }).sort((a, b) => Number(getTaskStatus(a) === 'completed') - Number(getTaskStatus(b) === 'completed'));

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.brand} />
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
      <Text style={styles.pageTitle}>My Tasks</Text>

      {/* Filter Tabs */}
      <View style={styles.filterContainer}>
        <View style={styles.filterTabs}>
          {(['all', 'pending', 'overdue', 'completed'] as TaskFilter[]).map((f) => (
            <TouchableOpacity
              key={f}
              style={[
                styles.filterTab,
                filter === f && styles.filterTabActive,
              ]}
              onPress={() => setFilter(f)}
            >
              <Text numberOfLines={1} style={[
                styles.filterTabText,
                filter === f && styles.filterTabTextActive,
              ]}>
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Task List */}
      {filteredTasks.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Card variant="soft" style={styles.emptyCard}>
            <View style={styles.emptyState}>
              <Icon name="inbox" size={48} color={colors.mutedForeground} />
              <Text style={styles.emptyTitle}>No tasks found</Text>
              <Text style={styles.emptyDesc}>
                {filter === 'all' 
                  ? 'Tasks assigned to you will appear here'
                  : `No ${filter} tasks at the moment`}
              </Text>
            </View>
          </Card>
        </View>
      ) : (
        <View style={styles.taskList}>
          {filteredTasks.map((task) => {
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
    </ScrollView>
  );
}

// Task Card Component
function TaskCard({ task, status, onPress }: any) {
  const statusColors: any = {
    pending: colors.brand,
    overdue: colors.destructive,
    half_day: colors.warning,
    completed: colors.success,
  };

  const statusLabels: any = {
    pending: 'Pending',
    overdue: 'Overdue',
    half_day: 'Half day',
    completed: 'Completed',
  };

  const priorityColors: any = {
    normal: 'default',
    high: 'warning',
    critical: 'destructive',
  };

  return (
    <TouchableOpacity style={styles.taskCard} onPress={onPress} activeOpacity={0.8}>
      <View style={styles.taskCardMain}>
        <View style={[styles.taskCheck, { backgroundColor: status === 'completed' ? colors.successSoft : colors.muted }]}>
          <Icon 
            name={status === 'completed' ? 'checkCircle' : 'clipboard'} 
            size={18} 
            color={status === 'completed' ? colors.success : colors.mutedForeground} 
          />
        </View>
        <View style={styles.taskCopy}>
          <Text style={styles.taskTitle} numberOfLines={2}>{task.title}</Text>
          {task.description && (
            <Text style={styles.taskDescription} numberOfLines={1}>{task.description}</Text>
          )}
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
          variant={priorityColors[task.priority] as any}
          size="sm"
        >
          {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)}
        </Badge>
        <Badge 
          variant={status === 'overdue' ? 'destructive' : status === 'completed' ? 'success' : status === 'half_day' ? 'warning' : 'brand'}
          size="sm"
        >
          {statusLabels[status]}
        </Badge>
        {task.eta && (
          <View style={[styles.dueDate, status === 'overdue' && styles.dueDateOverdue]}>
            <Icon name="calendar" size={14} color={status === 'overdue' ? colors.destructive : colors.mutedForeground} />
            <Text style={[styles.dueDateText, status === 'overdue' && styles.dueDateOverdueText]}>
              {formatDate(task.eta)}
            </Text>
          </View>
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
  pageTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.foreground,
    paddingTop: spacing.md,
  },
  filterContainer: {},
  filterTabs: {
    flexDirection: 'row',
    backgroundColor: colors.muted,
    borderRadius: borderRadius.lg,
    padding: 4,
    gap: 4,
  },
  filterTab: {
    flex: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  filterTabActive: {
    backgroundColor: colors.background,
    ...shadows.sm,
  },
  filterTabText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.mutedForeground,
  },
  filterTabTextActive: {
    color: colors.brand,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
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
    alignItems: 'flex-start',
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
    marginTop: 2,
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
  taskDescription: {
    fontSize: fontSize.sm,
    color: colors.mutedForeground,
  },
  taskSubline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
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
});