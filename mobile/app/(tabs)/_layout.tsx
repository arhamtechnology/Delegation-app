import React, { useEffect, useRef } from 'react';
import { addNotificationReceivedListener, clearLastNotificationResponseAsync, DEFAULT_ACTION_IDENTIFIER } from 'expo-notifications';
import { AppState } from 'react-native';
import { supabase } from '@/lib/supabase';
import { AppEvents, eventEmitter } from '@/utils/eventEmitter';
import { markNotificationRead, notificationDestination } from '@/lib/notification-links';
import { Redirect, Tabs, useRouter } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { useNotificationResponse } from '@/providers';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/styles/colors';

export default function TabsLayout() {
  const { user, notificationPermission, loading, sessionRestoreFailed } = useAuth();

  if (loading) return null;
  if (!user) return <Redirect href={sessionRestoreFailed ? "/" : "/(auth)/login"} />;
  if (notificationPermission && !notificationPermission.granted) {
    return <Redirect href="/notification-permission" />;
  }

  return (
    <>
      <NotificationNavigation employeeId={user.id} />
      <LiveWorkSync employeeId={user.id} />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.brand,
          tabBarInactiveTintColor: colors.mutedForeground,
          tabBarStyle: {
            backgroundColor: colors.background,
            borderTopWidth: 1,
            borderTopColor: colors.border,
            paddingBottom: 8,
            height: 70,
          },
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '600',
          },
          tabBarIconStyle: {
            marginBottom: 2,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Dashboard',
            tabBarIcon: ({ focused, color }) => (
              <Ionicons name={focused ? 'home' : 'home-outline'} size={24} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="tasks"
          options={{
            title: 'Tasks',
            tabBarIcon: ({ focused, color }) => (
              <Ionicons name={focused ? 'document-text' : 'document-text-outline'} size={24} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="checklists"
          options={{
            title: 'Checklists',
            tabBarIcon: ({ focused, color }) => (
              <Ionicons name={focused ? 'list' : 'list-outline'} size={24} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="notifications"
          options={{
            title: 'Notifications',
            tabBarIcon: ({ focused, color }) => (
              <Ionicons name={focused ? 'notifications' : 'notifications-outline'} size={24} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="more"
          options={{
            title: 'More',
            tabBarIcon: ({ focused, color }) => (
              <Ionicons name={focused ? 'ellipsis-horizontal' : 'ellipsis-horizontal-outline'} size={24} color={color} />
            ),
          }}
        />
      </Tabs>
    </>
  );
}

function NotificationNavigation({ employeeId }: { employeeId: string }) {
  const response = useNotificationResponse();
  const consumed = useRef<typeof response>();
  const router = useRouter();

  useEffect(() => {
    if (!response || response === consumed.current || response.actionIdentifier !== DEFAULT_ACTION_IDENTIFIER) return;

    consumed.current = response;
    const data = response.notification.request.content.data;
    const destination = notificationDestination(data ?? {});
    if (destination) router.push(destination);
    else if (data?.notificationId) router.navigate('/(tabs)/notifications');

    if (typeof data?.notificationId === 'string') {
      void markNotificationRead(data.notificationId, employeeId).catch(console.warn);
    }
    void clearLastNotificationResponseAsync().catch(console.warn);
  }, [employeeId, response, router]);

  return null;
}

// Screens fetch once on mount, so tell them to reload whenever server-side work may have changed.
function LiveWorkSync({ employeeId }: { employeeId: string }) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A push and its realtime row usually arrive together; reload once for both.
    const workChanged = () => {
      clearTimeout(timer);
      timer = setTimeout(() => eventEmitter.dispatchEvent(AppEvents.WORK_CHANGED), 500);
    };

    const pushes = addNotificationReceivedListener(workChanged);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') workChanged();
    });
    // Overdue is derived from eta vs now, so recheck each minute while the app is open.
    const tick = setInterval(() => {
      if (AppState.currentState === 'active') workChanged();
    }, 60_000);
    const channel = supabase
      .channel(`work-${employeeId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `recipient_employee_id=eq.${employeeId}` }, workChanged)
      .subscribe();

    return () => {
      clearTimeout(timer);
      clearInterval(tick);
      pushes.remove();
      appState.remove();
      void supabase.removeChannel(channel);
    };
  }, [employeeId]);

  return null;
}
