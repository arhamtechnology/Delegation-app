import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { supabase, type ChecklistItem } from '@/lib/supabase';
import { checklistItemFields, getChecklistStatus, setChecklistCompleted } from '@/lib/checklists';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/Icons';
import { colors, spacing, fontSize, fontWeight } from '@/styles/colors';
import { formatDate, formatDateTime } from '@/utils/dateUtils';
import { AppEvents, eventEmitter } from '@/utils/eventEmitter';

export default function ChecklistDetailScreen() {
  const { checklistId } = useLocalSearchParams<{ checklistId: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [checklist, setChecklist] = useState<ChecklistItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [updating, setUpdating] = useState(false);

  async function fetchChecklist(employeeId: string) {
    const { data, error } = await supabase
      .from('checklist_items')
      .select(checklistItemFields)
      .eq('id', checklistId)
      .eq('employee_id', employeeId)
      .maybeSingle();
    if (error) throw error;
    return data;
  }

  useEffect(() => {
    let current = true;
    setLoading(true);
    setLoadError(false);

    if (checklistId && user?.id) {
      fetchChecklist(user.id)
        .then(item => { if (current) setChecklist(item); })
        .catch(() => { if (current) setLoadError(true); })
        .finally(() => { if (current) setLoading(false); });
    } else {
      setChecklist(null);
      setLoading(false);
    }

    return () => { current = false; };
  }, [checklistId, user?.id]);

  const toggleChecklist = async () => {
    if (!checklist || !user || updating) return;

    setUpdating(true);
    try {
      await setChecklistCompleted(checklist.id, checklist.status !== 'completed');
      eventEmitter.dispatchEvent(AppEvents.CHECKLIST_UPDATED);
      try {
        setChecklist(await fetchChecklist(user.id));
      } catch {
        setLoadError(true);
      }
    } catch (error) {
      Alert.alert('Could not update checklist', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setUpdating(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }

  if (loadError || !checklist) {
    return (
      <View style={styles.errorContainer}>
        <Icon name="warning" size={48} color={colors.destructive} />
        <Text style={styles.errorTitle}>{loadError ? 'Could not load checklist' : 'Checklist not found'}</Text>
        <Button variant="primary" onPress={() => router.back()}>Go Back</Button>
      </View>
    );
  }

  const status = getChecklistStatus(checklist);
  const statusLabels = { pending: 'Pending', overdue: 'Overdue', completed: 'Completed', deactivated: 'Deactivated' };

  return (
    <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
      <Button variant="ghost" onPress={() => router.back()}>
        <Icon name="arrowLeft" size={24} color={colors.foreground} />
        <Text>Checklists</Text>
      </Button>
      <Card variant="default" style={styles.card}>
        <Text style={styles.checklistTitleText}>{checklist.task}</Text>
        <Badge variant={status === 'overdue' ? 'destructive' : status === 'completed' ? 'success' : 'brand'}>
          {statusLabels[status]}
        </Badge>
        <Text style={styles.infoValue}>
          Due {checklist.due_at ? formatDateTime(checklist.due_at) : formatDate(checklist.due_date)}
        </Text>
        {checklist.completed_at && (
          <Text style={styles.infoValue}>Completed {formatDateTime(checklist.completed_at)}</Text>
        )}
        {status !== 'deactivated' && (
          <Button variant="primary" loading={updating} onPress={toggleChecklist}>
            {status === 'completed' ? 'Reopen Checklist' : 'Complete Checklist'}
          </Button>
        )}
      </Card>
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.canvas,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.canvas,
    paddingHorizontal: spacing.lg,
    gap: spacing.lg,
  },
  errorTitle: {
    fontSize: fontSize.lg,
    fontWeight: '600',
    color: colors.foreground,
    textAlign: 'center',
  },
  checklistTitleText: {
    fontSize: 22,
    fontWeight: '600',
    color: colors.foreground,
    letterSpacing: -0.3,
  },
  infoValue: {
    fontSize: fontSize.base,
    fontWeight: '500',
    color: colors.foreground,
  },
  card: { padding: spacing.md, gap: spacing.md },
});
