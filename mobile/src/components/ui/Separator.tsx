import React from 'react';
import { View, StyleSheet, ViewProps } from 'react-native';
import { cn } from '../../utils/cn';
import { colors, spacing } from '../../styles/colors';

interface SeparatorProps extends ViewProps {
  orientation?: 'horizontal' | 'vertical';
  className?: string;
}

export const Separator = React.forwardRef<View, SeparatorProps>(
  ({ orientation = 'horizontal', className, style, ...props }, ref) => (
    <View
      ref={ref}
      style={[
        styles.separator,
        orientation === 'vertical' ? styles.vertical : styles.horizontal,
        style,
      ]}
      {...props}
    />
  )
);

Separator.displayName = 'Separator';

const styles = StyleSheet.create({
  separator: {
    backgroundColor: colors.border,
  },
  horizontal: {
    height: 1,
    width: '100%',
  },
  vertical: {
    width: 1,
    height: '100%',
  },
});