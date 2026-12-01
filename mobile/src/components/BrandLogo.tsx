import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { cn } from '../utils/cn';
import { Svg, Path } from 'react-native-svg';
import { colors } from '../styles/colors';

// The web app's mark (public/brand/delegation-mark.svg).
export function BrandMark({ size = 28, color = colors.brand }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size * (252 / 392)} viewBox="0 0 392 252">
      <Path fill={color} d="M26 0H266A126 126 0 0 1 266 252H79L105 193H266A67 67 0 0 0 266 59H0ZM66 96H267A29.5 29.5 0 0 1 267 155H39Z" />
    </Svg>
  );
}

export function BrandBadge({ size = 36, markSize = 20, className }: { size?: number; markSize?: number; className?: string }) {
  return (
    <View
      style={[
        styles.badge,
        { width: size, height: size },
      ]}
    >
      <BrandMark size={markSize} color={colors.brand} />
    </View>
  );
}

interface BrandLogoProps {
  subtitle?: string;
  className?: string;
  markSize?: number;
  badgeSize?: number;
}

export function BrandLogo({ subtitle, className, markSize = 20, badgeSize = 36 }: BrandLogoProps) {
  return (
    <View style={styles.logoContainer}>
      <BrandBadge size={badgeSize} markSize={markSize} />
      <View style={styles.textContainer}>
        <Text style={styles.title}>Delegation</Text>
        {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: colors.brandSoft,
    borderWidth: 1,
    borderColor: colors.brandLine,
  },
  logoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  textContainer: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.foreground,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    color: colors.mutedForeground,
  },
});