import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, TouchableOpacityProps, ActivityIndicator } from 'react-native';
import { cn } from '../../utils/cn';
import { colors, fontSize, fontWeight, borderRadius, spacing, shadows } from '../../styles/colors';

interface ButtonProps extends TouchableOpacityProps {
  variant?: 'primary' | 'ghost' | 'outline' | 'destructive';
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  loading?: boolean;
  children: React.ReactNode;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = React.forwardRef<TouchableOpacity, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      fullWidth = false,
      loading = false,
      children,
      leftIcon,
      rightIcon,
      style,
      disabled,
      className,
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || loading;

    const baseStyles = {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      borderRadius: borderRadius.md,
      ...(fullWidth ? { width: '100%' } : {}),
    };

    const variantStyles = {
      primary: {
        backgroundColor: colors.brand,
        borderWidth: 0,
      },
      ghost: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.lineStrong,
      },
      outline: {
        backgroundColor: 'transparent',
        borderWidth: 1,
        borderColor: colors.lineStrong,
      },
      destructive: {
        backgroundColor: colors.destructive,
        borderWidth: 0,
      },
    };

    const sizeStyles = {
      sm: {
        minHeight: 36,
        paddingHorizontal: 11,
        fontSize: fontSize.sm,
        gap: 6,
      },
      md: {
        minHeight: 42,
        paddingHorizontal: 16,
        fontSize: fontSize.base,
        gap: 8,
      },
      lg: {
        minHeight: 50,
        paddingHorizontal: 20,
        fontSize: fontSize.lg,
        gap: 10,
      },
    };

    const textColors = {
      primary: colors.primaryForeground,
      ghost: colors.textMutedStrong,
      outline: colors.textMutedStrong,
      destructive: colors.destructiveForeground,
    };

    const pressedOpacity = variant === 'ghost' || variant === 'outline' ? 0.7 : 0.85;

    return (
      <TouchableOpacity
        ref={ref}
        style={[
          baseStyles,
          variantStyles[variant],
          sizeStyles[size],
          isDisabled && { opacity: 0.6 },
          style,
        ]}
        disabled={isDisabled}
        activeOpacity={pressedOpacity}
        accessibilityState={{ disabled: isDisabled }}
        {...props}
      >
        {loading ? (
          <ActivityIndicator size="small" color={textColors[variant]} />
        ) : (
          <>
            {leftIcon && <View style={{ marginRight: size === 'sm' ? 2 : 4 }}>{leftIcon}</View>}
            <Text
              style={{
                color: textColors[variant],
                fontSize: sizeStyles[size].fontSize,
                fontWeight: fontWeight.semibold,
                lineHeight: sizeStyles[size].fontSize * 1.2,
              }}
            >
              {children}
            </Text>
            {rightIcon && <View style={{ marginLeft: size === 'sm' ? 2 : 4 }}>{rightIcon}</View>}
          </>
        )}
      </TouchableOpacity>
    );
  }
);

Button.displayName = 'Button';
