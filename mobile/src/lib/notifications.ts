import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { supabase } from './supabase';

// Configure notification behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export interface NotificationPermissionStatus {
  granted: boolean;
  canAskAgain: boolean;
  status: Notifications.PermissionStatus;
}

class NotificationService {
  private static instance: NotificationService;
  private initialized = false;
  private androidAlertChannelsReady = false;
  private notificationListener: Notifications.Subscription | null = null;

  static getInstance(): NotificationService {
    if (!NotificationService.instance) {
      NotificationService.instance = new NotificationService();
    }
    return NotificationService.instance;
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;

    if (Platform.OS === 'android') {
      await this.setupAndroidChannels();
    }

    // Request permissions on startup
    const permission = await this.requestPermissions();
    if (!permission.granted) {
      console.warn('Notification permissions not granted');
    }

    // Listen for notifications while app is in foreground
    this.notificationListener = Notifications.addNotificationReceivedListener(this.handleNotificationReceived);
    
    this.initialized = true;
  }

  private pushToken: string | null = null;

  // Registers this phone for server push (app notifications: new work, ETA reminders). Needs a
  // physical device, granted permission and, on Android, FCM credentials in the EAS project.
  async registerPushToken(): Promise<void> {
    try {
      if (!(await this.getPermissions()).granted) return;
      const projectId = Constants.expoConfig?.extra?.eas?.projectId;
      const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
      const platform = this.androidAlertChannelsReady ? 'android-assignments' : Platform.OS;
      const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: platform });
      if (error) throw error;
      this.pushToken = token;
    } catch (error) {
      console.warn('Push registration failed:', error);
    }
  }

  // Call before signing out, while the session can still remove its own token.
  async unregisterPushToken(): Promise<void> {
    if (!this.pushToken) return;
    const { error } = await supabase.rpc('unregister_push_token', { p_token: this.pushToken });
    if (error) console.warn('Push unregistration failed:', error);
    this.pushToken = null;
  }

  private async setupAndroidChannels(): Promise<void> {
    if (this.androidAlertChannelsReady) return;

    const standardVibration = [0, 250, 250, 250];
    const channels = {
      'updates': { name: 'Work updates', vibrationPattern: standardVibration },
      'new-assignments': { name: 'New assignments', vibrationPattern: standardVibration },
      'task-eta': { name: 'Task ETA Notifications', vibrationPattern: standardVibration, lightColor: '#0000fe' },
      'task-due-soon': { name: 'Task Due Soon Notifications', vibrationPattern: standardVibration, lightColor: '#ef8a2c' },
      'task-overdue': { name: 'Task Overdue Notifications', vibrationPattern: [0, 500, 250, 500], lightColor: '#dc2f45' },
    };
    for (const [id, channel] of Object.entries(channels)) {
      const options: Notifications.NotificationChannelInput = {
        ...channel,
        importance: id === 'task-overdue' ? Notifications.AndroidImportance.MAX : Notifications.AndroidImportance.HIGH,
        sound: 'default',
        enableVibrate: true,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      };
      await Notifications.setNotificationChannelAsync(id, options);

      // Android retains the sound and vibration settings of channels already installed.
      if (id !== 'task-eta' && id !== 'new-assignments') {
        await Notifications.setNotificationChannelAsync(`${id}-alerts`, {
          ...options,
          name: channel.name.replace(/ Notifications$/, '') + ' alerts',
        });
      }
    }
    this.androidAlertChannelsReady = Number(Platform.Version) >= 26;
  }

  async requestPermissions(): Promise<NotificationPermissionStatus> {
    if (Platform.OS === 'android') {
      const { status } = await Notifications.getPermissionsAsync();
      if (status === 'granted') {
        return { granted: true, canAskAgain: true, status: 'granted' };
      }
    }

    const { status, canAskAgain } = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
        allowAnnouncements: true,
        allowProvisional: false,
      },
    });

    return {
      granted: status === 'granted',
      canAskAgain,
      status,
    };
  }

  async getPermissions(): Promise<NotificationPermissionStatus> {
    const { status, canAskAgain } = await Notifications.getPermissionsAsync();
    return {
      granted: status === 'granted',
      canAskAgain,
      status,
    };
  }

  // Cancel all notifications for a task
  async cancelTaskNotifications(taskId: string): Promise<void> {
    try {
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      const taskNotifications = scheduled.filter(
        (n) => n.content.data?.taskId === taskId
      );
      
      for (const n of taskNotifications) {
        await Notifications.cancelScheduledNotificationAsync(n.identifier);
      }
    } catch (error) {
      console.error('Failed to cancel task notifications:', error);
    }
  }

  // Cancel all notifications
  async cancelAllNotifications(): Promise<void> {
    await Notifications.cancelAllScheduledNotificationsAsync();
  }

  // Handle notification received while app is in foreground
  private handleNotificationReceived = (notification: Notifications.Notification): void => {
    // Could update UI, show in-app banner, etc.
    console.log('Notification received:', notification);
  };

  // Get badge count
  async getBadgeCount(): Promise<number> {
    return Notifications.getBadgeCountAsync();
  }

  // Set badge count
  async setBadgeCount(count: number): Promise<void> {
    await Notifications.setBadgeCountAsync(count);
  }

  // Clear badge
  async clearBadge(): Promise<void> {
    await Notifications.setBadgeCountAsync(0);
  }

  // Cleanup
  cleanup(): void {
    this.notificationListener?.remove();
    this.initialized = false;
  }
}

export const notificationService = NotificationService.getInstance();
