import React from 'react';
import { View, TextInput, StyleSheet, TextInputProps, Text } from 'react-native';
import { cn } from '../../utils/cn';
import { colors, fontSize, fontWeight, borderRadius, spacing, shadows } from '../../styles/colors';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  className?: string;
}

export const Input = React.forwardRef<TextInput, InputProps>(
  (
    {
      label,
      error,
      helperText,
      leftIcon,
      rightIcon,
      className,
      style,
      disabled,
      ...props
    },
    ref
  ) => {
    const hasError = !!error;

    return (
      <View style={styles.container}>
        {label && (
          <Text style={styles.label}>{label}</Text>
        )}
        <View style={[
          styles.inputWrapper,
          hasError && styles.inputWrapperError,
          disabled && styles.inputWrapperDisabled,
        ]}>
          {leftIcon && (
            <View style={styles.iconLeft}>{leftIcon}</View>
          )}
          <TextInput
            ref={ref}
            style={[
              styles.input,
              hasError && styles.inputError,
              disabled && styles.inputDisabled,
              { paddingLeft: leftIcon ? spacing.sm : spacing.md },
              { paddingRight: rightIcon ? spacing.sm : spacing.md },
              style,
            ]}
            disabled={disabled}
            {...props}
          />
          {rightIcon && (
            <View style={styles.iconRight}>{rightIcon}</View>
          )}
        </View>
        {hasError && error && (
          <Text style={styles.errorText}>{error}</Text>
        )}
        {!hasError && helperText && (
          <Text style={styles.helperText}>{helperText}</Text>
        )}
      </View>
    );
  }
);

Input.displayName = 'Input';

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  label: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    color: colors.textMutedStrong,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: borderRadius.md,
    minHeight: 44,
    ...shadows.sm,
  },
  inputWrapperError: {
    borderColor: colors.destructive,
    borderWidth: 2,
  },
  inputWrapperDisabled: {
    backgroundColor: colors.muted,
    borderColor: colors.border,
  },
  input: {
    flex: 1,
    fontSize: fontSize.base,
    color: colors.inkStrong,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  inputError: {
    color: colors.inkStrong,
  },
  inputDisabled: {
    color: colors.textMuted,
  },
  iconLeft: {
    paddingLeft: spacing.md,
  },
  iconRight: {
    paddingRight: spacing.md,
  },
  errorText: {
    fontSize: fontSize.sm,
    color: colors.destructive,
    marginTop: 2,
  },
  helperText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    marginTop: 2,
  },
});