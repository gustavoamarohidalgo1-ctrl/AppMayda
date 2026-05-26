import type { Dispatch, SetStateAction } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  Text,
  View,
} from 'react-native';
import { AlertCircle, BadgeCheck, LockKeyhole } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';

import { AppButton, AppPanel, AppTextField } from '@appmayda/shared/components/ui';
import type { AdminStyles } from '../types/admin';

type AdminLoginLockStatus = {
  attemptsLeft: number;
  failedAttempts: number;
  isLocked: boolean;
  remainingMs: number;
};

export type LoginModuleProps = {
  authEmail: string;
  authPassword: string;
  handleLogin: () => void;
  handlePasswordReset: () => void;
  isAuthenticating: boolean;
  isRecoveringPassword: boolean;
  localAdminEnabled: boolean;
  loginAttemptAlertActive: boolean;
  loginLockStatus: AdminLoginLockStatus;
  pin: string;
  setAuthEmail: Dispatch<SetStateAction<string>>;
  setAuthPassword: Dispatch<SetStateAction<string>>;
  setPin: Dispatch<SetStateAction<string>>;
  styles: AdminStyles;
  useSupabaseAuth: boolean;
};

export function LoginModule({
  authEmail,
  authPassword,
  handleLogin,
  handlePasswordReset,
  isAuthenticating,
  isRecoveringPassword,
  localAdminEnabled,
  loginAttemptAlertActive,
  loginLockStatus,
  pin,
  setAuthEmail,
  setAuthPassword,
  setPin,
  styles,
  useSupabaseAuth,
}: LoginModuleProps) {
  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        behavior={Platform.select({ ios: 'padding', android: undefined })}
        style={styles.loginShell}
      >
        <AppPanel variant="surface" style={styles.loginCard}>
          <View style={styles.loginIcon}>
            <LockKeyhole color="#ffffff" size={28} strokeWidth={2.5} />
          </View>
          <Text style={styles.loginTitle}>Mayda Admin</Text>
          <Text style={styles.loginText}>
            {useSupabaseAuth
              ? 'Acceso seguro conectado a Supabase Auth.'
              : 'Panel privado para gestionar productos, stock y pedidos.'}
          </Text>

          <AppPanel variant="muted" style={styles.authModePanel}>
            <View style={styles.authModeLine}>
              <BadgeCheck color={useSupabaseAuth ? '#0f766e' : '#2563eb'} size={16} />
              <Text style={styles.authModeText}>
                {useSupabaseAuth
                  ? 'Sesion persistente con correo'
                  : localAdminEnabled
                    ? 'Modo local habilitado por entorno'
                    : 'Modo local desactivado'}
              </Text>
            </View>
            <View style={styles.authModeLine}>
              <LockKeyhole color="#64748b" size={16} />
              <Text style={styles.authModeText}>
                {useSupabaseAuth
                  ? 'Rol administrador por lista autorizada'
                  : localAdminEnabled
                    ? 'PIN temporal definido en .env'
                    : 'Requiere Supabase Auth para produccion'}
              </Text>
            </View>
            {loginLockStatus.isLocked || loginLockStatus.failedAttempts > 0 ? (
              <View style={styles.authModeLine}>
                <AlertCircle color={loginLockStatus.isLocked ? '#b42318' : '#b45309'} size={16} />
                <Text style={styles.authModeText}>
                  {loginAttemptAlertActive && !loginLockStatus.isLocked
                    ? `Alerta: ${loginLockStatus.failedAttempts} intentos fallidos`
                    : loginLockStatus.isLocked
                    ? `Bloqueado ${Math.ceil(loginLockStatus.remainingMs / 60000)} min`
                    : `Intentos restantes: ${loginLockStatus.attemptsLeft}`}
                </Text>
              </View>
            ) : null}
          </AppPanel>

          {useSupabaseAuth ? (
            <>
              <AppTextField
                autoCapitalize="none"
                inputStyle={styles.pinInput}
                keyboardType="email-address"
                label="Correo administrador"
                placeholder="admin@tienda.com"
                shellStyle={styles.pinInputShell}
                value={authEmail}
                onChangeText={setAuthEmail}
              />

              <AppTextField
                inputStyle={styles.pinInput}
                label="Contrasena"
                placeholder="Contrasena"
                secureTextEntry
                shellStyle={styles.pinInputShell}
                value={authPassword}
                onChangeText={setAuthPassword}
                onSubmitEditing={handleLogin}
              />
            </>
          ) : (
            <AppTextField
              inputStyle={styles.pinInput}
              keyboardType="number-pad"
              label="PIN de acceso"
              maxLength={12}
              placeholder="PIN local"
              secureTextEntry
              shellStyle={styles.pinInputShell}
              testID="admin-local-pin-input"
              value={pin}
              onChangeText={setPin}
              onSubmitEditing={handleLogin}
            />
          )}

          <AppButton
            disabled={isAuthenticating || loginLockStatus.isLocked}
            label={isAuthenticating ? 'Ingresando...' : 'Ingresar al panel'}
            testID="admin-login-submit-button"
            style={styles.primaryButton}
            onPress={handleLogin}
          />

          {useSupabaseAuth ? (
            <Pressable
              disabled={isRecoveringPassword}
              style={styles.recoveryButton}
              onPress={handlePasswordReset}
            >
              <Text style={styles.recoveryButtonText}>
                {isRecoveringPassword ? 'Enviando recuperacion...' : 'Recuperar contrasena'}
              </Text>
            </Pressable>
          ) : null}

          <AppPanel variant="muted" style={styles.loginHint}>
            <AlertCircle color="#64748b" size={16} />
            <Text style={styles.loginHintText}>
              {useSupabaseAuth
                ? 'Usa un usuario creado en Supabase Authentication.'
                : localAdminEnabled
                  ? 'Modo local activo solo para desarrollo. Al configurar Supabase se activa login con correo.'
                  : 'Configura Supabase o habilita modo local en .env solo durante desarrollo.'}
            </Text>
          </AppPanel>
        </AppPanel>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
