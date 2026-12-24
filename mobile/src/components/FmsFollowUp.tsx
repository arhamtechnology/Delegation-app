import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { addFmsFollowUp, type FmsWorkItem } from '../lib/fms';
import { colors, spacing, borderRadius, fontSize } from '../styles/colors';
import { Button } from './ui/Button';
import { Input } from './ui/Input';

const dayMs = 24 * 60 * 60000;
const daysAhead = 31;
// Workspace time is Asia/Kolkata (UTC+05:30, no DST).
const dayKey = (at: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(at));
// Half hours from 7:00 AM to 11:30 PM. Chips, not a native picker: the app has none, and adding one needs a new store build.
const times = Array.from({ length: 34 }, (_, index) => {
  const minutes = 7 * 60 + index * 30;
  const hour = Math.floor(minutes / 60);
  const minute = String(minutes % 60).padStart(2, '0');
  return { value: `${String(hour).padStart(2, '0')}:${minute}`, label: `${hour % 12 || 12}:${minute} ${hour < 12 ? 'AM' : 'PM'}` };
});
const toDate = (day: string, time: string) => new Date(`${day}T${time}:00+05:30`);

function Chips({ options, value, onChange, disabled }: { options: { value: string; label: string }[]; value: string; onChange: (value: string) => void; disabled: boolean }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <TouchableOpacity key={option.value} style={[styles.chip, selected && styles.chipSelected]} onPress={() => onChange(option.value)} disabled={disabled}
            accessibilityRole="radio" accessibilityState={{ selected }}>
            <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

/** A remark and the new date and time the work will be done, which becomes its deadline. */
export function FmsFollowUp({ item, onClose, onSaved }: { item: FmsWorkItem; onClose: () => void; onSaved: () => void }) {
  const days = useMemo(() => {
    const now = Date.now();
    return Array.from({ length: daysAhead }, (_, index) => {
      const value = dayKey(now + index * dayMs);
      const date = new Date(`${value}T12:00:00+05:30`).toLocaleDateString('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' });
      return { value, label: index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : date };
    });
  }, []);
  const [day, setDay] = useState('');
  const [time, setTime] = useState('');
  const [remark, setRemark] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const close = () => { if (!saving) onClose(); };

  const save = async () => {
    if (!day || !time) return setError('Pick the new date and time.');
    const eta = toDate(day, time);
    if (eta.getTime() <= Date.now()) return setError('Pick a time in the future.');
    setSaving(true);
    setError('');
    try {
      await addFmsFollowUp(item.id, eta.toISOString(), remark);
      onSaved();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save the follow-up. Try again.');
      setSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll}>
          <View style={styles.form} accessibilityViewIsModal>
            <Text style={styles.title} accessibilityRole="header">Follow up</Text>
            <Text style={styles.text}>{item.title}</Text>
            <Text style={styles.text}>When will this be done? This becomes the new deadline.</Text>
            <Text style={styles.label}>New date</Text>
            <Chips options={days} value={day} onChange={setDay} disabled={saving} />
            <Text style={styles.label}>New time</Text>
            <Chips options={times} value={time} onChange={setTime} disabled={saving} />
            <Input label="Remarks" placeholder="Why is it late, and what was promised?" value={remark} onChangeText={setRemark} editable={!saving} maxLength={2000} multiline style={styles.remark} />
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            <Button variant="primary" onPress={save} loading={saving}>Save follow-up</Button>
            <Button variant="ghost" onPress={close} disabled={saving}>Cancel</Button>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', padding: spacing.lg, backgroundColor: 'rgba(15, 18, 34, 0.45)' },
  scroll: { flexGrow: 0, backgroundColor: colors.background, borderRadius: borderRadius.lg },
  form: { padding: spacing.lg, gap: spacing.md },
  title: { fontSize: fontSize.lg, fontWeight: '600', color: colors.foreground },
  text: { fontSize: fontSize.base, color: colors.mutedForeground },
  label: { fontSize: fontSize.base, fontWeight: '600', color: colors.foreground },
  chips: { gap: spacing.sm },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.input, backgroundColor: colors.background },
  chipSelected: { borderColor: colors.brand, backgroundColor: colors.brandSoft },
  chipText: { fontSize: fontSize.base, color: colors.foreground },
  chipTextSelected: { color: colors.brandDark, fontWeight: '600' },
  remark: { minHeight: 84, textAlignVertical: 'top' },
  error: { color: colors.destructive },
});
