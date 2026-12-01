import React from 'react';
import { View, Text, StyleSheet, ViewProps } from 'react-native';
import { cn } from '../../utils/cn';
import { colors, fontSize, fontWeight, borderRadius, spacing } from '../../styles/colors';

interface BadgeProps extends ViewProps {
  variant?: 'default' | 'secondary' | 'destructive' | 'success' | 'warning' | 'info' | 'brand' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  children: React.ReactNode;
  dot?: boolean;
  dotColor?: string;
}

const variantStyles = {
  default: {
    backgroundColor: colors.muted,
    color: colors.mutedForeground,
  },
  secondary: {
    backgroundColor: colors.secondary,
    color: colors.secondaryForeground,
  },
  destructive: {
    backgroundColor: colors.errorSoft,
    color: colors.destructive,
  },
  success: {
    backgroundColor: colors.successSoft,
    color: colors.success,
  },
  warning: {
    backgroundColor: colors.warningSoft,
    color: colors.warning,
  },
  info: {
    backgroundColor: colors.infoSoft,
    color: colors.info,
  },
  brand: {
    backgroundColor: colors.brandSoft,
    color: colors.brandDark,
  },
  outline: {
    backgroundColor: 'transparent',
    color: colors.textMutedStrong,
    borderWidth: 1,
    borderColor: colors.border,
  },
};

const sizeStyles = {
  sm: {
    height: 20,
    paddingHorizontal: 8,
    fontSize: 11,
    gap: 4,
  },
  md: {
    height: 24,
    paddingHorizontal: 10,
    fontSize: 12,
    gap: 5,
  },
  lg: {
    height: 28,
    paddingHorizontal: 12,
    fontSize: 13,
    gap: 6,
  },
};

export const Badge = React.forwardRef<View, BadgeProps>(
  ({ variant = 'default', size = 'md', children, dot, dotColor, style, className, ...props }, ref) => {
    const vStyle = variantStyles[variant];
    const sStyle = sizeStyles[size];

    return (
      <View
        ref={ref}
        style={[
          styles.badge,
          vStyle,
          sStyle,
          style,
        ]}
        {...props}
      >
        {dot && (
          <View
            style={[
              styles.dot,
              { backgroundColor: dotColor || vStyle.color },
              { width: size === 'sm' ? 5 : size === 'md' ? 6 : 7, height: size === 'sm' ? 5 : size === 'md' ? 6 : 7 },
            ]}
          />
        )}
        <Text style={[{ color: vStyle.color, fontSize: sStyle.fontSize, fontWeight: fontWeight.semibold }, styles.text]}>
          {children}
        </Text>
      </View>
    );
  }
);

Badge.displayName = 'Badge';

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.full,
  },
  text: {
    lineHeight: 16,
  },
  dot: {
    borderRadius: borderRadius.full,
  },
});