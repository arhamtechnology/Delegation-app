import React from 'react';
import { Text, StyleSheet, TextProps } from 'react-native';
import { cn } from '../../utils/cn';
import { colors, fontSize, fontWeight } from '../../styles/colors';

interface LabelProps extends TextProps {
  required?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const Label = React.forwardRef<Text, LabelProps>(
  ({ required, size = 'md', className, style, children, ...props }, ref) => {
    const sizeStyles = {
      sm: { fontSize: fontSize.xs },
      md: { fontSize: fontSize.sm },
      lg: { fontSize: fontSize.base },
    };

    return (
      <Text
        ref={ref}
        style={[
          styles.label,
          sizeStyles[size],
          style,
        ]}
        {...props}
      >
        {children}
        {required && <Text style={styles.required}> *</Text>}
      </Text>
    );
  }
);

Label.displayName = 'Label';

const styles = StyleSheet.create({
  label: {
    fontWeight: fontWeight.semibold,
    color: colors.textMutedStrong,
  },
  required: {
    color: colors.destructive,
  },
});