import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { supabase, type ChecklistItem } from '@/lib/supabase';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/Icons';
import { checklistItemFields, getChecklistStatus, openChecklistStatuses, workspaceToday } from '@/lib/checklists';
import { colors, spacing, borderRadius, shadows, fontSize, fontWeight } from '@/styles/colors';
import { formatDate, formatDateTime } from '@/utils/dateUtils';
import { AppEvents, eventEmitter } from '@/utils/eventEmitter';

export default function ChecklistsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [pending, setPending] = useState<ChecklistItem[]>([]);
  const [doneToday, setDoneToday] = useState<ChecklistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  // silent: background refreshes keep the list on screen instead of the full-screen spinner.
  const loadChecklists = useCallback(async (silent = false) => {
    if (!user?.id) return;

    if (!silent) setLoading(true);
    setLoadError(false);
    try {
      // As the web: every open item (any day, oldest due first) and what was done today. Completed history is
      // not loaded, so open items never fall past the API's row limit.
      const [open, done] = await Promise.all([
        supabase
          .from('checklist_items')
          .select(checklistItemFields)
          .eq('employee_id', user.id)
          .in('status', openChecklistStatuses)
          .order('due_date', { ascending: true })
          .order('due_at', { ascending: true })
          .order('id'),
        supabase
          .from('checklist_items')
          .select(checklistItemFields)
          .eq('employee_id', user.id)
          .eq('status', 'completed')
          .eq('due_date', workspaceToday())
          .order('due_at', { ascending: true })
          .order('id'),
      ]);
      if (open.error) throw open.error;
      if (done.error) throw done.error;
      setPending(open.data);
      setDoneToday(done.data);
    } catch (error) {
      console.error('Failed to load checklists:', error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useFocusEffect(useCallback(() => {
    void loadChecklists();
  }, [loadChecklists]));

  useEffect(() => {
    const refresh = () => void loadChecklists(true);
    eventEmitter.addEventListener(AppEvents.WORK_CHANGED, refresh);
    return () => eventEmitter.removeEventListener(AppEvents.WORK_CHANGED, refresh);
  }, [loadChecklists]);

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
        <RefreshControl refreshing={loading} onRefresh={loadChecklists} colors={[colors.brand]} />
      }
      contentContainerStyle={styles.scrollContent}
    >
      <View style={styles.header}>
        <Text style={styles.headerTitle}>My Checklists</Text>
        <Text style={styles.headerSubtitle}>
          {loadError ? "Pull down to retry." : `${pending.length} pending · ${doneToday.length} done today`}
        </Text>
      </View>

      {loadError || pending.length + doneToday.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Card variant="soft" style={styles.emptyCard}>
            <View style={styles.emptyState}>
              <Icon name="list" size={48} color={colors.mutedForeground} />
              <Text style={styles.emptyTitle}>{loadError ? "Could not load checklists" : "You're all caught up"}</Text>
              <Text style={styles.emptyDesc}>
                {loadError ? "Check your connection and try again." : "No checklist items are pending or due today."}
              </Text>
            </View>
          </Card>
        </View>
      ) : (
        <>
          {([['Pending', pending], ['Done today', doneToday]] as const).map(([title, list]) => list.length > 0 && (
            <View key={title} style={styles.checklistList}>
              <Text style={styles.groupTitle} accessibilityRole="header">{title} ({list.length})</Text>
              {list.map((checklist) => (
                <ChecklistCard
                  key={checklist.id}
                  checklist={checklist}
                  onPress={() => router.push({ pathname: '/checklist-detail', params: { checklistId: checklist.id } })}
                />
              ))}
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}

function ChecklistCard({ checklist, onPress }: { checklist: ChecklistItem; onPress: () => void }) {
  const status = getChecklistStatus(checklist);

  return (
    <TouchableOpacity style={styles.checklistCard} onPress={onPress} activeOpacity={0.8}>
      <View style={styles.checklistMain}>
        <View style={styles.checklistIcon}>
          <Icon name="clipboard" size={22} color={colors.brand} />
        </View>
        <View style={styles.checklistCopy}>
          <Text style={styles.checklistTitle} numberOfLines={2}>{checklist.task}</Text>
          <View style={styles.checklistMeta}>
            <View style={styles.metaItem}>
              <Icon name="calendar" size={14} color={colors.mutedForeground} />
              <Text style={styles.metaText}>
                Due {checklist.due_at ? formatDateTime(checklist.due_at) : formatDate(checklist.due_date)}
              </Text>
            </View>
          </View>
        </View>
        <Badge variant={status === 'overdue' ? 'destructive' : status === 'completed' ? 'success' : status === 'half_day' ? 'warning' : 'brand'} size="sm">
          {status === 'overdue' ? 'Overdue' : status === 'completed' ? 'Completed' : status === 'half_day' ? 'Half day' : 'Pending'}
        </Badge>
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
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    gap: 4,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '600',
    color: colors.foreground,
  },
  headerSubtitle: {
    fontSize: fontSize.base,
    color: colors.mutedForeground,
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
  checklistList: {
    gap: spacing.md,
  },
  groupTitle: {
    fontSize: fontSize.base,
    fontWeight: '600',
    color: colors.mutedForeground,
    paddingHorizontal: spacing.xs,
  },
  checklistCard: {
    padding: spacing.lg,
    backgroundColor: colors.card,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  checklistMain: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  checklistIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  checklistCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  checklistTitle: {
    fontSize: fontSize.lg,
    fontWeight: '600',
    color: colors.foreground,
  },
  checklistMeta: {
    flexDirection: 'row',
    gap: spacing.lg,
    marginTop: spacing.xs,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: fontSize.sm,
    color: colors.mutedForeground,
  },
});