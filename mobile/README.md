# Delegation Mobile App

A sleek and minimal React Native app for task delegation and follow-up, built with Expo and matching the web app's UI design system.

## Features

- **Authentication**: Email/username + password login with Supabase
- **Mandatory Notification Permissions**: App requires notification permission on first login
- **Task Notifications**:
  - ETA reminder at 5:30 PM for tasks due today
  - 5-minute warning before task deadline
  - 5-minute overdue alert after task deadline
- **Dashboard**: Overview of pending, overdue, completed tasks and checklists
- **Tasks Management**: View, filter, and update task status
- **Checklists**: View assigned checklist items, complete them, and reopen them
- **Notifications Center**: In-app notification history with read/unread states
- **Profile & Settings**: Notification preferences, appearance, support

## Design System

Matches the web app's design:
- Brand color: `#0000fe` (Electric Blue)
- Typography: Geist font family
- Spacing: Consistent 4px base unit
- Border radius: 10px base
- Shadows: Subtle elevation system

## Getting Started

### Prerequisites

- Node.js 18+
- Expo CLI (`npm install -g expo-cli`)
- EAS CLI (`npm install -g eas-cli`)
- Android Studio (for Android development)
- Xcode (for iOS development, macOS only)

### Installation

```bash
cd mobile
npm install
```

### Configuration

1. **Environment Variables**: Create `.env` file:
```env
EXPO_PUBLIC_SUPABASE_URL=your_supabase_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

2. **Google Services** (for push notifications):
   - Copy `google-services.json.template` to `google-services.json`
   - Fill in your Firebase project details
   - Enable Cloud Messaging in Firebase Console

3. **Supabase Setup**:
   - Ensure your Supabase project has the required tables (employees, tasks, notifications, checklist_items)
   - Enable Row Level Security policies
   - Configure auth providers

### Development

```bash
# Start development server
npm start

# Run on Android
npm run android

# Run on iOS (macOS only)
npm run ios

# Run on web
npm run web
```

### Building for Production

```bash
# Configure EAS
eas build:configure

# Build for Android (APK for testing)
eas build --platform android --profile preview

# Build for Android (AAB for Play Store)
eas build --platform android --profile production

# Build for iOS
eas build --platform ios --profile production
```

### Submitting to Stores

```bash
# Submit to Google Play
eas submit --platform android

# Submit to App Store
eas submit --platform ios
```

## Notification System

The app implements three types of local notifications:

1. **ETA Notification** (5:30 PM)
   - Triggered at 5:30 PM on the task due date
   - Channel: `task-eta` (High importance)

2. **Due Soon Notification** (5 minutes before)
   - Triggered 5 minutes before task due time
   - Channel: `task-due-soon` (High importance)

3. **Overdue Notification** (5 minutes after)
   - Triggered 5 minutes after task due time
   - Channel: `task-overdue` (Max importance)

### Permission Flow

1. User logs in
2. App initializes notification service
3. If permission not granted, shows `NotificationPermissionScreen`
4. User must allow notifications to proceed
5. If denied permanently, user is directed to device settings

## Project Structure

```
mobile/
├── app/                    # Expo Router screens
│   ├── (auth)/            # Authentication screens
│   ├── (tabs)/            # Main tab navigation
│   ├── _layout.tsx        # Root layout
│   └── index.tsx          # Entry point with auth redirect
├── src/
│   ├── components/        # Reusable UI components
│   │   ├── ui/           # Base UI components
│   │   ├── Icons.tsx     # Custom icons
│   │   ├── BrandLogo.tsx # Brand logo component
│   │   └── ...
│   ├── context/          # React contexts
│   │   └── AuthContext.tsx
│   ├── lib/              # Core libraries
│   │   ├── supabase.ts   # Supabase client & types
│   │   └── notifications.ts # Notification service
│   ├── screens/          # Screen components
│   ├── styles/           # Design system
│   │   └── colors.ts     # Color palette
│   ├── utils/            # Utility functions
│   └── providers.tsx     # App providers
├── assets/               # Static assets
├── app.json              # Expo config
├── eas.json              # EAS build config
└── package.json
```

## Key Components

### NotificationService (`src/lib/notifications.ts`)

Singleton service handling:
- Permission requests
- Notification scheduling/cancellation
- Android notification channels
- Foreground/background handling
- Badge management

### AuthContext (`src/context/AuthContext.tsx`)

Manages:
- User session state
- Login/logout
- Notification permission state
- Mandatory permission enforcement

### UI Components (`src/components/ui/`)

- `Button` - Primary, ghost, outline, destructive variants
- `Card` - Default, soft, outlined variants
- `Input` - With label, error, helper text, icons
- `Badge` - Multiple color variants with dot indicator
- `Avatar` - With initials or image
- `Sheet` - Bottom sheet modal
- `ProgressBar` - With tone variants

## Customization

### Colors

Edit `src/styles/colors.ts` to customize the color palette.

### Icons

Add new icons to `src/components/Icons.tsx` following the existing pattern.

### Notification Timing

Modify `scheduleTaskNotifications` in `src/lib/notifications.ts` to change:
- ETA time (default 5:30 PM)
- Before-due interval (default 5 minutes)
- Overdue interval (default 5 minutes)

## Troubleshooting

### Notifications not working on Android

1. Ensure `google-services.json` is properly configured
2. Check that Firebase Cloud Messaging is enabled
3. Verify notification channels are created (check logcat)
4. Test with `adb shell cmd notification post` 

### Build failures

1. Clear cache: `expo start -c`
2. Delete `node_modules` and reinstall
3. Check EAS build logs for specific errors

### Supabase connection issues

1. Verify environment variables
2. Check Supabase project status
3. Confirm RLS policies allow mobile access

## License

Private - Delegation App