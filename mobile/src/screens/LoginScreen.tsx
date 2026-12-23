import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ActivityIndicator,
  Pressable,
} from 'react-native';
import { Redirect } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from '../components/BrandLogo';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Label } from '../components/ui/Label';
import { Card } from '../components/ui/Card';
import { Icon } from '../components/Icons';
import { colors, spacing, borderRadius, shadows, fontSize, fontWeight } from '../styles/colors';
import { cn } from '../utils/cn';

export default function LoginScreen() {
  const { user, signIn, loading: authLoading, sessionRestoreFailed } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [resetMessage, setResetMessage] = useState('');

  useEffect(() => {
    // Check for password reset success in URL params (for web)
    // In mobile, this would come from deep link
  }, []);

  const handleSubmit = async () => {
    setError('');
    setLoading(true);

    const result = await signIn(username, password);
    
    setLoading(false);

    if (result.error) {
      setError(result.error);
    }
  };

  // The reset runs on the web app: its email link opens there too.
  const openPasswordReset = () => {
    Linking.openURL('https://task.arham.app/forgot-password').catch(() => setError('Could not open the browser. Go to task.arham.app/forgot-password.'));
  };

  if (!authLoading && (user || sessionRestoreFailed)) return <Redirect href="/" />;

  const isFormValid = username.trim() && password.length > 0;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
    >
      <View style={styles.content}>
        {/* Brand Logo */}
        <View style={styles.logoSection}>
          <BrandLogo subtitle="Task delegation & follow-up" markSize={28} badgeSize={48} />
        </View>

        {/* Login Card */}
        <Card variant="default" style={styles.loginCard}>
          <View style={styles.cardContent}>
            <Text style={styles.title}>Sign in to your workspace</Text>
            <Text style={styles.subtitle}>Use your company account to continue.</Text>

            {resetMessage && (
              <View style={styles.successMessage}>
                <Icon name="checkCircle" size={16} color={colors.success} />
                <Text style={styles.successText}>{resetMessage}</Text>
              </View>
            )}

            <View style={styles.form}>
              {/* Username Field */}
              <View style={styles.field}>
                <Label htmlFor="username">Username or email</Label>
                <Input
                  id="username"
                  placeholder="e.g. ea-001 or you@company.com"
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                  autoCompleteType="username"
                  textContentType="username"
                  leftIcon={<Icon name="user" size={20} color={colors.mutedForeground} />}
                  style={styles.input}
                />
              </View>

              {/* Password Field */}
              <View style={styles.field}>
                <View style={styles.passwordLabelRow}>
                  <Label htmlFor="password">Password</Label>
                  <Text style={styles.forgotPassword} accessibilityRole="link" onPress={openPasswordReset}>
                    Forgot password?
                  </Text>
                </View>
                <Input
                  id="password"
                  placeholder="Enter your password"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCompleteType="password"
                  textContentType="password"
                  leftIcon={<Icon name="lock" size={20} color={colors.mutedForeground} />}
                  rightIcon={
                    <Pressable
                      onPress={() => setShowPassword(!showPassword)}
                      hitSlop={12}
                      accessibilityRole="button"
                      accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                    >
                      <Icon name={showPassword ? 'eyeOff' : 'eye'} size={20} color={colors.mutedForeground} />
                    </Pressable>
                  }
                  style={styles.input}
                />
              </View>

              {error && (
                <View style={styles.errorMessage}>
                  <Icon name="warning" size={16} color={colors.destructive} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}

              <Button
                variant="primary"
                fullWidth
                size="lg"
                loading={loading || authLoading}
                onPress={handleSubmit}
                disabled={!isFormValid || loading || authLoading}
                style={styles.submitButton}
              >
                {loading || authLoading ? (
                  <>
                    <ActivityIndicator size="small" color={colors.primaryForeground} />
                    <Text style={{ marginLeft: 8 }}>Signing in...</Text>
                  </>
                ) : (
                  'Sign in'
                )}
              </Button>
            </View>
          </View>
        </Card>

        <Text style={styles.versionText}>Delegation v1.0.0</Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
    justifyContent: 'center',
  },
  logoSection: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  loginCard: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  cardContent: {
    padding: spacing.xl,
    gap: spacing.lg,
  },
  title: {
    fontSize: 24,
    fontWeight: '600',
    color: colors.foreground,
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: fontSize.base,
    color: colors.mutedForeground,
    textAlign: 'center',
    lineHeight: fontSize.base * 1.5,
  },
  successMessage: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.successSoft,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: {
    fontSize: fontSize.sm,
    color: colors.success,
    flex: 1,
  },
  form: {
    gap: spacing.lg,
  },
  field: {
    gap: spacing.xs,
  },
  passwordLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  forgotPassword: {
    fontSize: fontSize.sm,
    color: colors.brand,
    fontWeight: '500',
  },
  input: {},
  errorMessage: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.errorSoft,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.destructive,
  },
  errorText: {
    fontSize: fontSize.sm,
    color: colors.destructive,
    flex: 1,
  },
  submitButton: {
    marginTop: spacing.sm,
  },
  versionText: {
    marginTop: spacing.xl,
    textAlign: 'center',
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
});