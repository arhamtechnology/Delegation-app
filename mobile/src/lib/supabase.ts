import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { exchangeAt, withLegacySession } from './legacy-session';

// Expo SecureStore adapter for Supabase
const ExpoSecureStoreAdapter = {
  getItem: (key: string) => {
    if (Platform.OS === 'web') {
      return Promise.resolve(localStorage.getItem(key));
    }
    return SecureStore.getItemAsync(key);
  },
  setItem: (key: string, value: string) => {
    if (Platform.OS === 'web') {
      localStorage.setItem(key, value);
      return Promise.resolve();
    }
    return SecureStore.setItemAsync(key, value);
  },
  removeItem: (key: string) => {
    if (Platform.OS === 'web') {
      localStorage.removeItem(key);
      return Promise.resolve();
    }
    return SecureStore.deleteItemAsync(key);
  },
};

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://your-project.supabase.co';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'your-anon-key';
const employeeStorageKey = `delegation-${new URL(supabaseUrl).hostname}-employee`;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: withLegacySession(ExpoSecureStoreAdapter, (token) => exchangeAt('https://task.arham.app/api/auth/exchange', token)),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Types
export interface Employee {
  id: string;
  auth_user_id: string;
  username: string;
  email: string;
  name: string;
  role: 'super_admin' | 'assigner' | 'ea' | 'doer';
  avatar_url?: string;
  must_change_password: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export async function readAndroidSessionEmployee(authUserId: string): Promise<Employee | null> {
  if (Platform.OS !== 'android') return null;

  try {
    const saved = await ExpoSecureStoreAdapter.getItem(employeeStorageKey);
    const employee: Employee | null = saved ? JSON.parse(saved) : null;
    return employee?.auth_user_id === authUserId && typeof employee.id === 'string' ? employee : null;
  } catch {
    return null;
  }
}

export async function saveAndroidSessionEmployee(employee: Employee | null) {
  if (Platform.OS !== 'android') return;

  try {
    if (employee) {
      const { id, auth_user_id, username, email, name, role, avatar_url, must_change_password, is_active, created_at, updated_at } = employee;
      const profile: Employee = { id, auth_user_id, username, email, name, role, avatar_url, must_change_password, is_active, created_at, updated_at };
      await ExpoSecureStoreAdapter.setItem(employeeStorageKey, JSON.stringify(profile));
    } else {
      await ExpoSecureStoreAdapter.removeItem(employeeStorageKey);
    }
  } catch {
    console.warn('Could not update the locally stored workspace profile.');
  }
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  assignee_id?: string;
  assigned_by_name?: string;
  // DB values: pending, closed, not_required (see modules/tasks/task-data.js)
  status: string;
  priority: 'normal' | 'high' | 'critical';
  category?: string;
  eta?: string;
  completed_at?: string;
  // Due while the assignee is on a half day (computed by the database)
  half_day?: boolean;
  completion_notes?: string | null;
  proof_required?: boolean;
  created_at: string;
  updated_at: string;
  assignee?: Pick<Employee, 'id' | 'name' | 'username' | 'email'>;
}

export interface Notification {
  id: string;
  recipient_employee_id: string;
  // task_created, checklist_created, fms_created, *_due_soon, *_overdue, *_completed, ...
  kind: string;
  title: string;
  body?: string;
  task_id?: string;
  entity_type?: string;
  entity_id?: string;
  read_at?: string;
  created_at: string;
}

export interface ChecklistItem {
  id: string;
  task: string;
  due_date: string;
  due_at: string | null;
  status: 'pending' | 'completed' | 'overdue' | 'deactivated';
  completed_at: string | null;
  half_day: boolean;
}
