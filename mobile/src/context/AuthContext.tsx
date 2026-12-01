import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { readAndroidSessionEmployee, saveAndroidSessionEmployee, supabase, type Employee } from '../lib/supabase';
import { notificationService, NotificationPermissionStatus } from '../lib/notifications';
import * as Notifications from 'expo-notifications';

interface AuthContextType {
  user: Employee | null;
  loading: boolean;
  sessionRestoreFailed: boolean;
  signIn: (username: string, password: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
  notificationPermission: NotificationPermissionStatus | null;
  requestNotificationPermission: () => Promise<NotificationPermissionStatus>;
  mustChangePassword: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Employee | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionRestoreFailed, setSessionRestoreFailed] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermissionStatus | null>(null);

  const signOutRevision = useRef(0);

  // Initialize auth state
  const refreshSession = useCallback(async () => {
    setLoading(true);
    setSessionRestoreFailed(false);
    const revision = signOutRevision.current;
    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError && (isAuthRetryableFetchError(sessionError) || sessionError.status === 429)) {
        throw sessionError;
      }
      if (session) {
        const { data, error, status } = await supabase
          .from('employees')
          .select('*')
          .eq('auth_user_id', session.user.id)
          .maybeSingle();

        let employee: Employee | null = data;
        if (error && (status === 0 || status === 429 || status >= 500) &&
            session.expires_at && session.expires_at * 1000 > Date.now()) {
          employee = await readAndroidSessionEmployee(session.user.id);
        }
        if (revision !== signOutRevision.current) return;
        if (error && !employee) throw error;

        if (!error) await saveAndroidSessionEmployee(employee);
        if (revision !== signOutRevision.current) return;
        if (employee) {
          setUser(employee);
          setMustChangePassword(employee.must_change_password);
          
          // Initialize notifications after successful login (non-blocking)
          try {
            await notificationService.initialize();
            const perm = await notificationService.getPermissions();
            setNotificationPermission(perm);
            notificationService.registerPushToken();
          } catch (notifError) {
            console.warn('Notification init failed:', notifError);
          }
        }
      }
    } catch (error) {
      console.error('Session refresh error:', error);
      setSessionRestoreFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        signOutRevision.current += 1;
        void saveAndroidSessionEmployee(null);
        setUser(null);
        setMustChangePassword(false);
        try {
          notificationService.cleanup();
        } catch (e) {
          console.warn('Notification cleanup failed:', e);
        }
        setNotificationPermission(null);
      }
    });

    const appState = Platform.OS === 'web' ? undefined : AppState.addEventListener('change', (state) => {
      const refresh = state === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh();
      void refresh.catch((error) => console.warn('Could not update auth refresh:', error));
    });

    return () => {
      appState?.remove();
      subscription.unsubscribe();
    };
  }, [refreshSession]);

  const signIn = async (username: string, password: string) => {
    setLoading(true);
    try {
      const identifier = username.trim().toLowerCase();
      const isEmail = identifier.includes('@');
      const isUsername = /^[a-z]{2}-\d{3}$/.test(identifier);
      let email = identifier;

      if (!isEmail && !isUsername) {
        return { error: 'Enter a valid username such as ea-001 or a work email address.' };
      }

      if (isUsername) {
        try {
          const response = await fetch('https://task.arham.app/api/auth/resolve-login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: identifier }),
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok || typeof result.email !== 'string' || !result.email) {
            return { error: result.error || 'Unable to sign in with that username. Please try again.' };
          }
          email = result.email;
        } catch {
          return { error: 'The login service is unavailable. Please try again.' };
        }
      }

      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (signInError) {
        return { error: signInError.message };
      }

      if (data.user) {
        const { data: employee, error: employeeError } = await supabase
          .from('employees')
          .select('*')
          .eq('auth_user_id', data.user.id)
          .single();

        if (employeeError || !employee) {
          await supabase.auth.signOut();
          return { error: 'This account is not linked to a workspace employee profile. Contact your administrator.' };
        }

        await saveAndroidSessionEmployee(employee);
        setUser(employee);
        setMustChangePassword(employee.must_change_password);

        // Initialize notifications and request permission (mandatory) - non-blocking
        try {
          await notificationService.initialize();
          const perm = await notificationService.requestPermissions();
          setNotificationPermission(perm);
          notificationService.registerPushToken();
        } catch (notifError) {
          console.warn('Notification permission failed:', notifError);
          // Don't block login if notifications fail
          setNotificationPermission({ granted: false, canAskAgain: true, status: Notifications.PermissionStatus.DENIED });
        }
      }

      return {};
    } catch (error) {
      console.error('Sign in error:', error);
      return { error: 'An unexpected error occurred. Please try again.' };
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    try {
      await notificationService.unregisterPushToken();
    } catch (error) {
      console.warn('Push unregistration failed:', error);
    }
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) throw error;
  };

  const requestNotificationPermission = async () => {
    try {
      const perm = await notificationService.requestPermissions();
      setNotificationPermission(perm);
      notificationService.registerPushToken();
      return perm;
    } catch (error) {
      console.error('Request permission error:', error);
      return { granted: false, canAskAgain: false, status: Notifications.PermissionStatus.DENIED };
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        sessionRestoreFailed,
        signIn,
        signOut,
        refreshSession,
        notificationPermission,
        requestNotificationPermission,
        mustChangePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}