import React, { useEffect, useState } from 'react';
import { getDocumentAsync, type DocumentPickerAsset } from 'expo-document-picker';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { supabase, type ChecklistItem } from '@/lib/supabase';
import { checklistItemFields, getChecklistStatus, setChecklistCompleted } from '@/lib/checklists';
import { proofMimeTypes, uploadProof } from '@/lib/task-proof';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/Icons';
import { colors, spacing, fontSize, fontWeight } from '@/styles/colors';
import { formatDate, formatDateTime } from '@/utils/dateUtils';
import { AppEvents, eventEmitter } from '@/utils/eventEmitter';

type ChecklistDetail = ChecklistItem & { template: { proof_required: boolean } | null; proofCount: number };

export default function ChecklistDetailScreen() {
  const { checklistId } = useLocalSearchParams<{ checklistId: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [checklist, setChecklist] = useState<ChecklistDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [proof, setProof] = useState<DocumentPickerAsset | null>(null);

  async function fetchChecklist(employeeId: string): Promise<ChecklistDetail | null> {
    const [item, proofs] = await Promise.all([
      supabase
        .from('checklist_items')
        .select(`${checklistItemFields},template:checklist_templates!checklist_items_template_id_fkey(proof_required)`)
        .eq('id', checklistId)
        .eq('employee_id', employeeId)
        .maybeSingle(),
      // Counted as the server's proof_required check does.
      supabase
        .from('checklist_item_updates')
        .select('id', { count: 'exact', head: true })
        .eq('checklist_item_id', checklistId)
        .or('update_type.eq.proof,proof_url.not.is.null'),
    ]);
    if (item.error) throw item.error;
    if (proofs.error) throw proofs.error;
    // template is many-to-one, so PostgREST returns an object, not the array the types infer.
    return item.data && ({ ...item.data, proofCount: proofs.count ?? 0 } as unknown as ChecklistDetail);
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

  const chooseProof = async () => {
    try {
      const result = await getDocumentAsync({ type: proofMimeTypes, copyToCacheDirectory: true });
      if (!result.canceled) setProof(result.assets[0]);
    } catch {
      Alert.alert('Could not open the file picker', 'Please try again.');
    }
  };

  // 'complete' and 'attach' upload the chosen proof first; 'attach' adds proof without changing the status.
  const save = async (action: 'complete' | 'reopen' | 'attach') => {
    if (!checklist || !user || updating) return;

    setUpdating(true);
    let changed = false;
    try {
      if (proof && action !== 'reopen') {
        await uploadProof('checklist', checklist.id, user.auth_user_id, proof);
        setProof(null);
        changed = true;
      }
      if (action !== 'attach') {
        await setChecklistCompleted(checklist.id, action === 'complete');
        changed = true;
      }
    } catch (error) {
      Alert.alert('Could not update checklist', error instanceof Error ? error.message : 'Please try again.');
    }
    if (changed) {
      eventEmitter.dispatchEvent(AppEvents.CHECKLIST_UPDATED);
      try {
        setChecklist(await fetchChecklist(user.id));
      } catch {
        setLoadError(true);
      }
    }
    setUpdating(false);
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
  const statusLabels = { pending: 'Pending', overdue: 'Overdue', half_day: 'Half day', completed: 'Completed', deactivated: 'Deactivated' };

  return (
    <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
      <Button variant="ghost" onPress={() => router.back()}>
        <Icon name="arrowLeft" size={24} color={colors.foreground} />
        <Text>Checklists</Text>
      </Button>
      <Card variant="default" style={styles.card}>
        <Text style={styles.checklistTitleText}>{checklist.task}</Text>
        <Badge variant={status === 'overdue' ? 'destructive' : status === 'completed' ? 'success' : status === 'half_day' ? 'warning' : 'brand'}>
          {statusLabels[status]}
        </Badge>
        <Text style={styles.infoValue}>
          Due {checklist.due_at ? formatDateTime(checklist.due_at) : formatDate(checklist.due_date)}
        </Text>
        {checklist.completed_at && (
          <Text style={styles.infoValue}>Completed {formatDateTime(checklist.completed_at)}</Text>
        )}
        {status !== 'deactivated' && (
          <>
            <Text style={styles.proofText}>
              {checklist.proofCount
                ? `${checklist.proofCount} proof file${checklist.proofCount === 1 ? '' : 's'} attached.`
                : checklist.template?.proof_required ? 'Proof is mandatory. Add a file before completing.' : 'Proof is optional.'}
            </Text>
            <Button variant="outline" onPress={chooseProof} disabled={updating}>
              {proof ? 'Change proof file' : 'Upload proof'}
            </Button>
            {proof && <Text style={styles.proofText} numberOfLines={2}>{proof.name}</Text>}
            {proof && (
              <Button variant="ghost" onPress={() => setProof(null)} disabled={updating}>Remove file</Button>
            )}
            {status === 'completed' ? (
              <>
                {proof && <Button variant="primary" loading={updating} onPress={() => save('attach')}>Attach proof</Button>}
                <Button variant={proof ? 'ghost' : 'primary'} loading={!proof && updating} disabled={updating} onPress={() => save('reopen')}>Reopen Checklist</Button>
              </>
            ) : (
              <Button variant="primary" loading={updating} onPress={() => save('complete')}>
                {proof ? 'Upload & Complete' : 'Complete Checklist'}
              </Button>
            )}
          </>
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
  proofText: {
    fontSize: fontSize.sm,
    color: colors.mutedForeground,
  },
});
