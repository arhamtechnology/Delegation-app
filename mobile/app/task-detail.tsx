import React, { useEffect, useRef, useState } from 'react';
import { getDocumentAsync, type DocumentPickerAsset } from 'expo-document-picker';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { supabase, Task } from '@/lib/supabase';
import { proofMimeTypes, uploadProof } from '@/lib/task-proof';
import { Input } from '@/components/ui/Input';
import { notificationService } from '@/lib/notifications';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { Icon } from '@/components/Icons';
import { colors, spacing, borderRadius, shadows, fontSize, fontWeight } from '@/styles/colors';
import { formatDate, formatDateTime, relativeTime, getTaskStatus } from '@/utils/dateUtils';
import { eventEmitter, AppEvents } from '@/utils/eventEmitter';

export default function TaskDetailScreen() {
  const { taskId } = useLocalSearchParams<{ taskId: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [task, setTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [showCompletion, setShowCompletion] = useState(false);
  const [remarks, setRemarks] = useState('');
  const [proof, setProof] = useState<DocumentPickerAsset | null>(null);
  const [proofAttached, setProofAttached] = useState(false);
  const [completionError, setCompletionError] = useState('');
  const submitting = useRef(false);

  useEffect(() => {
    loadTask();
  }, [taskId]);

  const loadTask = async () => {
    if (!taskId) return;
    
    try {
      setLoading(true);
      
      const { data, error } = await supabase
        .from('tasks')
        .select(`
          *,
          half_day,
          assignee:employees!tasks_assignee_id_fkey(id, name, username, email)
        `)
        .eq('id', taskId)
        .single();

      if (error) throw error;
      setTask(data);
    } catch (error) {
      console.error('Failed to load task:', error);
    } finally {
      setLoading(false);
    }
  };

  const chooseProof = async () => {
    try {
      const result = await getDocumentAsync({ type: proofMimeTypes, copyToCacheDirectory: true });
      if (!result.canceled) {
        setProof(result.assets[0]);
        setCompletionError('');
      }
    } catch {
      setCompletionError('Could not open the file picker. Try again.');
    }
  };

  const completeTask = async () => {
    if (!task || !user || submitting.current) return;

    submitting.current = true;
    setUpdating(true);
    setCompletionError('');
    try {
      if (proof) {
        await uploadProof('task', task.id, user.auth_user_id, proof);
        setProofAttached(true);
        setProof(null);
      }

      const now = new Date().toISOString();
      const updates = {
        status: 'closed',
        completed_at: now,
        updated_at: now,
        completion_notes: remarks.trim() || null,
      };
      const { data, error } = await supabase
        .from('tasks')
        .update(updates)
        .eq('id', task.id)
        .not('status', 'in', '(closed,not_required)')
        .is('completed_at', null)
        .select('id')
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error('This task changed or you no longer have permission to complete it.');

      setTask({ ...task, ...updates });
      setShowCompletion(false);
      void notificationService.cancelTaskNotifications(task.id);
      eventEmitter.dispatchEvent(AppEvents.TASK_UPDATED);
      eventEmitter.dispatchEvent(AppEvents.NOTIFICATIONS_CHANGED);
    } catch (error) {
      setCompletionError(error instanceof Error ? error.message : 'Could not complete the task. Try again.');
    } finally {
      submitting.current = false;
      setUpdating(false);
    }
  };

  const closeCompletion = () => {
    if (!submitting.current) setShowCompletion(false);
  };

  const status = task ? getTaskStatus(task) : 'pending';

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }

  if (!task) {
    return (
      <View style={styles.errorContainer}>
        <Icon name="warning" size={48} color={colors.destructive} />
        <Text style={styles.errorTitle}>Task not found</Text>
        <Button variant="primary" onPress={() => router.back()}>
          Go Back
        </Button>
      </View>
    );
  }

  const priorityColors: any = {
    normal: 'default',
    high: 'warning',
    critical: 'destructive',
  };

  const statusColors: any = {
    pending: 'brand',
    overdue: 'destructive',
    half_day: 'warning',
    completed: 'success',
  };

  const statusLabels: any = {
    pending: 'Pending',
    overdue: 'Overdue',
    half_day: 'Half day',
    completed: 'Completed',
  };

  return (
    <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Icon name="arrowLeft" size={24} color={colors.foreground} />
        </TouchableOpacity>
        <View style={styles.headerTitle}>
          <Text style={styles.taskTitleText} numberOfLines={2}>{task.title}</Text>
        </View>
        <View style={styles.headerRight} />
      </View>

      {/* Status Badges */}
      <View style={styles.badgeRow}>
        <Badge variant={priorityColors[task.priority] as any} size="md">
          {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)}
        </Badge>
        <Badge variant={statusColors[status] as any} size="md">
          {statusLabels[status]}
        </Badge>
      </View>

      {/* Description */}
      {task.description && (
        <Card variant="default" style={styles.card}>
          <Text style={styles.sectionTitle}>Description</Text>
          <Text style={styles.descriptionText}>{task.description}</Text>
        </Card>
      )}

      {/* Due Date */}
      {task.eta && (
        <Card variant="default" style={styles.card}>
          <View style={styles.infoRow}>
            <View style={styles.infoIconWrapper}>
              <Icon name="calendar" size={20} color={status === 'overdue' ? colors.destructive : colors.brand} />
            </View>
            <View style={styles.infoText}>
              <Text style={styles.infoLabel}>Due Date</Text>
              <Text style={[styles.infoValue, status === 'overdue' && styles.infoValueOverdue]}>
                {formatDateTime(task.eta)}
              </Text>
              {status === 'overdue' && (
                <Text style={styles.overdueText}>OVERDUE</Text>
              )}
            </View>
          </View>
        </Card>
      )}

      {/* Assignee */}
      <Card variant="default" style={styles.card}>
        <View style={styles.infoRow}>
          <View style={styles.infoIconWrapper}>
            <Icon name="user" size={20} color={colors.brand} />
          </View>
          <View style={styles.infoText}>
            <Text style={styles.infoLabel}>Assignee</Text>
            <Text style={styles.infoValue}>{task.assignee?.name || 'Unassigned'}</Text>
          </View>
        </View>
        {task.assignee?.email && (
          <Text style={styles.infoSubValue}>{task.assignee.email}</Text>
        )}
      </Card>

      {/* Assigner */}
      {task.assigned_by_name && (
        <Card variant="default" style={styles.card}>
          <View style={styles.infoRow}>
            <View style={styles.infoIconWrapper}>
              <Icon name="user" size={20} color={colors.mutedForeground} />
            </View>
            <View style={styles.infoText}>
              <Text style={styles.infoLabel}>Assigned by</Text>
              <Text style={styles.infoValue}>{task.assigned_by_name}</Text>
            </View>
          </View>
        </Card>
      )}

      {/* Category */}
      {task.category && (
        <Card variant="default" style={styles.card}>
          <View style={styles.infoRow}>
            <View style={styles.infoIconWrapper}>
              <Icon name="list" size={20} color={colors.mutedForeground} />
            </View>
            <View style={styles.infoText}>
              <Text style={styles.infoLabel}>Category</Text>
              <Text style={styles.infoValue}>{task.category}</Text>
            </View>
          </View>
        </Card>
      )}

      {/* Timestamps */}
      <Card variant="default" style={styles.card}>
        <View style={styles.timestampRow}>
          <View style={styles.timestampItem}>
            <Text style={styles.timestampLabel}>Created</Text>
            <Text style={styles.timestampValue}>{relativeTime(task.created_at)}</Text>
          </View>
          <View style={styles.timestampItem}>
            <Text style={styles.timestampLabel}>Updated</Text>
            <Text style={styles.timestampValue}>{relativeTime(task.updated_at)}</Text>
          </View>
        </View>
      </Card>

      {/* Actions */}
      {status !== 'completed' && (
        <View style={styles.actions}>
          <Button
            variant={status === 'overdue' ? 'destructive' : 'primary'}
            fullWidth
            size="lg"
            onPress={() => {
              setRemarks(task.completion_notes ?? '');
              setProof(null);
              setCompletionError('');
              setShowCompletion(true);
            }}
            leftIcon={<Icon name="checkCircle" size={20} color={colors.primaryForeground} />}
          >
            Mark Complete
          </Button>
        </View>
      )}

      {status === 'completed' && task.completion_notes && (
        <Card variant="default" style={styles.card}>
          <Text style={styles.sectionTitle}>Completion remarks</Text>
          <Text style={styles.descriptionText}>{task.completion_notes}</Text>
        </Card>
      )}

      {status === 'completed' && (
        <View style={styles.completedNotice}>
          <Icon name="checkCircle" size={20} color={colors.success} />
          <Text style={styles.completedText}>
            Completed {task.completed_at ? `on ${formatDate(task.completed_at)}` : ''}
          </Text>
        </View>
      )}
      <Modal
        visible={showCompletion}
        transparent
        animationType="fade"
        onRequestClose={closeCompletion}
      >
        <KeyboardAvoidingView
          style={styles.completionOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView keyboardShouldPersistTaps="handled" style={styles.completionScroll}>
            <View style={styles.completionForm} accessibilityViewIsModal>
              <Text style={styles.sectionTitle} accessibilityRole="header">Complete task</Text>
              <Input
                label="Remarks (optional)"
                accessibilityLabel="Completion remarks"
                placeholder="Add a completion remark"
                value={remarks}
                onChangeText={setRemarks}
                editable={!updating}
                multiline
                style={styles.remarksInput}
              />
              <Text style={styles.descriptionText}>
                {proofAttached ? 'Proof attached.' : task.proof_required ? 'Proof required unless already attached.' : 'Proof is optional.'}
              </Text>
              <Button variant="outline" onPress={chooseProof} disabled={updating}>
                {proof ? 'Change proof file' : 'Upload proof'}
              </Button>
              {proof && <Text style={styles.descriptionText} numberOfLines={2}>{proof.name}</Text>}
              {proof && (
                <Button variant="ghost" onPress={() => setProof(null)} disabled={updating}>Remove file</Button>
              )}
              {completionError ? <Text accessibilityRole="alert" style={styles.completionError}>{completionError}</Text> : null}
              <Button variant="primary" onPress={completeTask} loading={updating}>Complete task</Button>
              <Button variant="ghost" onPress={closeCompletion} disabled={updating}>Cancel</Button>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  completionOverlay: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(15, 18, 34, 0.45)',
  },
  completionScroll: {
    flexGrow: 0,
    backgroundColor: colors.background,
    borderRadius: borderRadius.lg,
  },
  completionForm: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  remarksInput: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  completionError: {
    color: colors.destructive,
  },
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  backButton: {
    padding: spacing.sm,
  },
  headerTitle: {
    flex: 1,
    paddingHorizontal: spacing.md,
  },
  headerRight: {
    width: 44,
  },
  taskTitleText: {
    fontSize: 22,
    fontWeight: '600',
    color: colors.foreground,
    letterSpacing: -0.3,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    flexWrap: 'wrap',
  },
  card: {
    borderRadius: borderRadius.lg,
  },
  sectionTitle: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.mutedForeground,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.md,
  },
  descriptionText: {
    fontSize: fontSize.base,
    color: colors.foreground,
    lineHeight: fontSize.base * 1.6,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  infoIconWrapper: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  infoText: {
    flex: 1,
    gap: 2,
  },
  infoLabel: {
    fontSize: fontSize.sm,
    color: colors.mutedForeground,
  },
  infoValue: {
    fontSize: fontSize.base,
    fontWeight: '500',
    color: colors.foreground,
  },
  infoValueOverdue: {
    color: colors.destructive,
  },
  infoSubValue: {
    fontSize: fontSize.sm,
    color: colors.mutedForeground,
    marginTop: 2,
    marginLeft: 38 + spacing.md, // line up with the text beside the icon
  },
  overdueText: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.destructive,
    marginTop: 4,
  },
  timestampRow: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  timestampItem: {
    flex: 1,
    gap: 4,
  },
  timestampLabel: {
    fontSize: fontSize.sm,
    color: colors.mutedForeground,
  },
  timestampValue: {
    fontSize: fontSize.base,
    fontWeight: '500',
    color: colors.foreground,
  },
  actions: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  completedNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.successSoft,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    borderColor: colors.success,
  },
  completedText: {
    fontSize: fontSize.base,
    fontWeight: '500',
    color: colors.success,
  },
});