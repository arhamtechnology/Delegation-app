import React from 'react';
import { View, Text, StyleSheet, ViewProps, ImageSourcePropType } from 'react-native';
import { cn } from '../../utils/cn';
import { colors, fontSize, fontWeight, borderRadius, spacing } from '../../styles/colors';

interface AvatarProps extends ViewProps {
  src?: ImageSourcePropType;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const sizeMap = {
  xs: { size: 22, fontSize: 11, borderRadius: 7 },
  sm: { size: 31, fontSize: 13, borderRadius: 10 },
  md: { size: 34, fontSize: 14, borderRadius: 11 },
  lg: { size: 44, fontSize: 16, borderRadius: 14 },
  xl: { size: 54, fontSize: 18, borderRadius: 17 },
};

function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'U';
}

export const Avatar = React.forwardRef<View, AvatarProps>(
  ({ src, name = 'User', size = 'md', className, style, ...props }, ref) => {
    const { size: dimension, fontSize: fSize, borderRadius: radius } = sizeMap[size];
    const initials = getInitials(name);

    if (src) {
      return (
        <View
          ref={ref}
          style={[
            styles.container,
            { width: dimension, height: dimension, borderRadius: radius },
            style,
          ]}
          {...props}
        >
          <Image
            source={src}
            style={styles.image}
            resizeMode="cover"
          />
        </View>
      );
    }

    return (
      <View
        ref={ref}
        style={[
          styles.container,
          { width: dimension, height: dimension, borderRadius: radius },
          style,
        ]}
        {...props}
      >
        <Text style={[{ fontSize: fSize, fontWeight: fontWeight.bold }, styles.text]}>
          {initials}
        </Text>
      </View>
    );
  }
);

Avatar.displayName = 'Avatar';

// We need to import Image
import { Image } from 'react-native';

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brandTint,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  text: {
    color: colors.brandDark,
  },
});