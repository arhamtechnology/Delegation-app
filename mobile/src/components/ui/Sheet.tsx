import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ViewProps,
  Animated,
  Dimensions,
  Keyboard,
  Platform,
  BackHandler,
} from 'react-native';
import { cn } from '../../utils/cn';
import { colors, spacing, borderRadius, shadows, fontSize } from '../../styles/colors';
import { Icon } from '../Icons';
import { Button } from './Button';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  wide?: boolean;
  hideHandle?: boolean;
  onBackPress?: () => boolean;
}

export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  wide = false,
  hideHandle = false,
  onBackPress,
}: SheetProps) {
  const translateY = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const keyboardHeight = useRef(0);

  useEffect(() => {
    const keyboardDidShow = (e: any) => {
      keyboardHeight.current = e.endCoordinates.height;
      Animated.timing(translateY, {
        toValue: SCREEN_HEIGHT - e.endCoordinates.height - 20,
        duration: 250,
        useNativeDriver: true,
      }).start();
    };

    const keyboardDidHide = () => {
      keyboardHeight.current = 0;
      Animated.timing(translateY, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }).start();
    };

    const showSubscription = Keyboard.addListener('keyboardDidShow', keyboardDidShow);
    const hideSubscription = Keyboard.addListener('keyboardDidHide', keyboardDidHide);

    const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
      if (onBackPress) {
        return onBackPress();
      }
      onClose();
      return true;
    });

    if (open) {
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 0, duration: 300, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 0, duration: 150, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: SCREEN_HEIGHT, duration: 250, useNativeDriver: true }),
      ]).start(() => onClose());
    }

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
      backHandler.remove();
    };
  }, [open, onClose, onBackPress]);

  if (!open && translateY._value === SCREEN_HEIGHT) return null;

  const maxWidth = wide ? '90%' : '95%';
  const maxHeight = SCREEN_HEIGHT * 0.9;

  return (
    <Animated.View
      style={[
        styles.overlay,
        { opacity: fadeAnim },
      ]}
      pointerEvents={open ? 'auto' : 'none'}
    >
      <Animated.View
        onTouchStart={() => {}}
        style={[
          styles.sheet,
          {
            transform: [{ translateY }],
            maxHeight,
            width: maxWidth,
          },
        ]}
      >
        {!hideHandle && (
          <View style={styles.handleContainer}>
            <View style={styles.handle} />
          </View>
        )}
        <View style={styles.header}>
          <View style={styles.headerContent}>
            <Text style={styles.title}>{title}</Text>
            {description && <Text style={styles.description}>{description}</Text>}
          </View>
          <Button
            variant="ghost"
            size="sm"
            onPress={onClose}
            accessibilityLabel="Close"
          >
            <Icon name="close" size={20} />
          </Button>
        </View>
        <View style={styles.content}>{children}</View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 18, 34, 0.4)',
    justifyContent: 'flex-end',
    zIndex: 1000,
  },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.lg,
    ...shadows.lg,
    alignSelf: 'center',
  },
  handleContainer: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.md,
  },
  headerContent: {
    flex: 1,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.foreground,
    letterSpacing: -0.3,
  },
  description: {
    fontSize: fontSize.base,
    color: colors.mutedForeground,
    marginTop: spacing.xs,
    lineHeight: fontSize.base * 1.5,
  },
  content: {
    paddingTop: spacing.lg,
  },
});