import React from 'react';
import { View, Text, StyleSheet, ViewProps } from 'react-native';
import { cn } from '../../utils/cn';
import { colors, borderRadius } from '../../styles/colors';

interface ProgressBarProps extends ViewProps {
  value: number;
  tone?: 'blue' | 'purple' | 'mint' | 'orange' | 'red' | 'brand';
  height?: number;
  showLabel?: boolean;
}

const toneColors = {
  blue: colors.chart2,
  purple: colors.brand,
  mint: colors.success,
  orange: colors.warning,
  red: colors.destructive,
  brand: colors.brand,
};

export const ProgressBar = React.forwardRef<View, ProgressBarProps>(
  ({ value = 0, tone = 'brand', height = 6, showLabel = false, style, className, ...props }, ref) => {
    const clampedValue = Math.min(100, Math.max(0, value));
    const fillColor = toneColors[tone];

    return (
      <View ref={ref} style={[styles.container, style]} {...props}>
        <View style={styles.track}>
          <AnimatedView
            style={[
              styles.fill,
              { width: `${clampedValue}%`, backgroundColor: fillColor, height },
            ]}
          />
        </View>
        {showLabel && <Text style={styles.label}>{Math.round(clampedValue)}%</Text>}
      </View>
    );
  }
);

ProgressBar.displayName = 'ProgressBar';

// Simple animated view
import { Animated } from 'react-native';
const AnimatedView = Animated.View;

const styles = StyleSheet.create({
  container: {
    gap: 4,
  },
  track: {
    height: 6,
    borderRadius: borderRadius.full,
    backgroundColor: colors.muted,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: borderRadius.full,
  },
  label: {
    fontSize: 11,
    color: colors.mutedForeground,
    textAlign: 'right',
  },
});