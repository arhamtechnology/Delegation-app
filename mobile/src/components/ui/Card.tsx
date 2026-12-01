import React from 'react';
import { View, Text, StyleSheet, ViewProps } from 'react-native';
import { cn } from '../../utils/cn';
import { colors, borderRadius, spacing, shadows, fontSize } from '../../styles/colors';

interface CardProps extends ViewProps {
  variant?: 'default' | 'soft' | 'outlined';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  children: React.ReactNode;
}

export const Card = React.forwardRef<View, CardProps>(
  ({ variant = 'default', padding = 'md', style, className, children, ...props }, ref) => {
    const variantStyles = {
      default: {
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        ...shadows.sm,
      },
      soft: {
        backgroundColor: colors.surfaceSoft,
        borderWidth: 0,
      },
      outlined: {
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
      },
    };

    const paddingStyles = {
      none: 0,
      sm: spacing.md,
      md: spacing.lg,
      lg: spacing.xl,
    };

    return (
      <View
        ref={ref}
        style={[
          styles.card,
          variantStyles[variant],
          { padding: paddingStyles[padding], borderRadius: borderRadius.lg },
          style,
        ]}
        {...props}
      >
        {children}
      </View>
    );
  }
);

Card.displayName = 'Card';

export const CardHeader = React.forwardRef<View, ViewProps & { className?: string }>(
  ({ className, style, children, ...props }, ref) => (
    <View ref={ref} style={[styles.header, style]} {...props}>
      {children}
    </View>
  )
);
CardHeader.displayName = 'CardHeader';

export const CardTitle = React.forwardRef<Text, ViewProps & { className?: string }>(
  ({ className, style, children, ...props }, ref) => (
    <Text ref={ref} style={[styles.title, style]} {...props}>
      {children}
    </Text>
  )
);
CardTitle.displayName = 'CardTitle';

export const CardDescription = React.forwardRef<Text, ViewProps & { className?: string }>(
  ({ className, style, children, ...props }, ref) => (
    <Text ref={ref} style={[styles.description, style]} {...props}>
      {children}
    </Text>
  )
);
CardDescription.displayName = 'CardDescription';

export const CardContent = React.forwardRef<View, ViewProps & { className?: string }>(
  ({ className, style, children, ...props }, ref) => (
    <View ref={ref} style={[styles.content, style]} {...props}>
      {children}
    </View>
  )
);
CardContent.displayName = 'CardContent';

export const CardFooter = React.forwardRef<View, ViewProps & { className?: string }>(
  ({ className, style, children, ...props }, ref) => (
    <View ref={ref} style={[styles.footer, style]} {...props}>
      {children}
    </View>
  )
);
CardFooter.displayName = 'CardFooter';

const styles = StyleSheet.create({
  card: {
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
  },
  header: {
    gap: spacing.xs,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.cardForeground,
    letterSpacing: -0.3,
  },
  description: {
    fontSize: fontSize.base,
    color: colors.mutedForeground,
    lineHeight: fontSize.base * 1.5,
  },
  content: {},
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});