import { AlertTriangle } from 'lucide-react-native';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';

import { type AppErrorSurface } from '../utils/errorMonitoring';

export type AppErrorBoundaryContext = {
  appSurface: AppErrorSurface;
  componentStack?: string;
  errorId: string;
  retryCount: number;
  screen: string;
};

type AppErrorBoundaryProps = {
  appSurface: AppErrorSurface;
  children: ReactNode;
  fallbackMessage?: string;
  fallbackTitle?: string;
  onError?: (error: Error, context: AppErrorBoundaryContext) => Promise<void> | void;
  screen: string;
};

type AppErrorBoundaryState = {
  error: Error | null;
  errorId: string;
  retryCount: number;
};

const createBoundaryErrorId = () =>
  `boundary-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = {
    error: null,
    errorId: '',
    retryCount: 0,
  };

  static getDerivedStateFromError(error: Error): Partial<AppErrorBoundaryState> {
    return {
      error,
      errorId: createBoundaryErrorId(),
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    const { appSurface, onError, screen } = this.props;
    const { errorId, retryCount } = this.state;

    void Promise.resolve(
      onError?.(error, {
        appSurface,
        componentStack: errorInfo.componentStack ?? undefined,
        errorId,
        retryCount,
        screen,
      }),
    ).catch(() => undefined);
  }

  handleRetry = () => {
    this.setState(({ retryCount }) => ({
      error: null,
      errorId: '',
      retryCount: retryCount + 1,
    }));
  };

  render() {
    const { children, fallbackMessage, fallbackTitle } = this.props;
    const { error, errorId } = this.state;

    if (!error) {
      return children;
    }

    return (
      <SafeAreaView style={styles.safeArea} testID="app-error-boundary">
        <View style={styles.shell}>
          <View style={styles.iconWrap}>
            <AlertTriangle color="#b42318" size={24} strokeWidth={2.4} />
          </View>
          <Text style={styles.title}>{fallbackTitle ?? 'No pudimos mostrar esta pantalla'}</Text>
          <Text style={styles.message}>
            {fallbackMessage ?? 'Ya guardamos el reporte del error. Puedes intentar cargar la app otra vez.'}
          </Text>
          <Text selectable style={styles.errorId}>
            Reporte: {errorId}
          </Text>
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [styles.retryButton, pressed && styles.retryButtonPressed]}
            testID="app-error-boundary-retry"
            onPress={this.handleRetry}
          >
            <Text style={styles.retryText}>Intentar de nuevo</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }
}

const styles = StyleSheet.create({
  errorId: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 12,
    textAlign: 'center',
  },
  iconWrap: {
    alignItems: 'center',
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
    borderRadius: 8,
    borderWidth: 1,
    height: 52,
    justifyContent: 'center',
    width: 52,
  },
  message: {
    color: '#475569',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 21,
    marginTop: 10,
    maxWidth: 320,
    textAlign: 'center',
  },
  retryButton: {
    alignItems: 'center',
    backgroundColor: '#0f766e',
    borderRadius: 8,
    marginTop: 18,
    minHeight: 44,
    minWidth: 168,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  retryButtonPressed: {
    opacity: 0.78,
  },
  retryText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
  },
  safeArea: {
    backgroundColor: '#f8fafc',
    flex: 1,
  },
  shell: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  title: {
    color: '#0f172a',
    fontSize: 21,
    fontWeight: '900',
    marginTop: 16,
    textAlign: 'center',
  },
});
