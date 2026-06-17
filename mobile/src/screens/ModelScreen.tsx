import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { getInstalledModel, installModelFromUrl, removeInstalledModel, saveSideLoadedModel } from '../services/modelInstaller';
import { ModelMetadata } from '../types';
import { theme } from '../theme';

export function ModelScreen() {
  const [model, setModel] = useState<ModelMetadata | null>(null);
  const [url, setUrl] = useState('');
  const [sidePath, setSidePath] = useState('');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    refresh();
  }, []);

  async function refresh() {
    setModel(await getInstalledModel());
  }

  async function install() {
    if (!url.trim()) return;
    setError(null);
    setProgress(0);
    try {
      const installed = await installModelFromUrl(url.trim(), setProgress);
      setModel(installed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Install failed');
    } finally {
      setProgress(null);
    }
  }

  async function sideLoad() {
    if (!sidePath.trim()) return;
    const installed = await saveSideLoadedModel(sidePath.trim());
    setModel(installed);
  }

  async function reset() {
    await removeInstalledModel();
    setModel(null);
  }

  return (
    <View style={styles.screen}>
      <View style={styles.panel}>
        <Text style={styles.kicker}>LOCAL MODEL</Text>
        <Text style={styles.title}>{model ? 'Gemma is installed' : 'Install Gemma after APK setup'}</Text>
        <Text style={styles.body}>
          Keep the APK small. Put the model on the phone after install, then chat runs locally without network.
        </Text>

        {model && (
          <View style={styles.statusBox}>
            <Text style={styles.statusTitle}>{model.displayName}</Text>
            <Text style={styles.statusText}>Version: {model.version}</Text>
            <Text style={styles.statusText}>Path: {model.modelPath}</Text>
          </View>
        )}
      </View>

      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>Download model</Text>
        <TextInput
          value={url}
          onChangeText={setUrl}
          placeholder="https://.../gemma-local.task"
          placeholderTextColor={theme.colors.faint}
          autoCapitalize="none"
          style={styles.field}
        />
        <Pressable style={styles.primaryButton} onPress={install}>
          <Text style={styles.primaryText}>{progress === null ? 'Install Model' : `Downloading ${Math.round(progress * 100)}%`}</Text>
        </Pressable>
      </View>

      <View style={styles.panel}>
        <Text style={styles.sectionTitle}>Side-load path</Text>
        <TextInput
          value={sidePath}
          onChangeText={setSidePath}
          placeholder="/storage/emulated/0/Download/gemma-local.task"
          placeholderTextColor={theme.colors.faint}
          autoCapitalize="none"
          style={styles.field}
        />
        <Pressable style={styles.secondaryButton} onPress={sideLoad}>
          <Text style={styles.secondaryText}>Use Local Path</Text>
        </Pressable>
      </View>

      {error && <Text style={styles.error}>{error}</Text>}

      {model && (
        <Pressable style={styles.dangerButton} onPress={reset}>
          <Text style={styles.dangerText}>Forget Installed Model</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 14,
    gap: 12,
  },
  panel: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 12,
  },
  kicker: {
    color: theme.colors.accent,
    fontSize: 12,
    fontWeight: '900',
  },
  title: {
    color: theme.colors.text,
    fontSize: 24,
    lineHeight: 29,
    fontWeight: '900',
  },
  body: {
    color: theme.colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  sectionTitle: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: '900',
  },
  field: {
    minHeight: 48,
    color: theme.colors.text,
    backgroundColor: theme.colors.bg,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  primaryButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: theme.colors.accent,
  },
  primaryText: {
    color: theme.colors.onAccent,
    fontWeight: '900',
  },
  secondaryButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: theme.colors.surface2,
  },
  secondaryText: {
    color: theme.colors.text,
    fontWeight: '900',
  },
  statusBox: {
    backgroundColor: theme.colors.accentSoft,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  statusTitle: {
    color: theme.colors.accent,
    fontWeight: '900',
  },
  statusText: {
    color: theme.colors.text,
    fontSize: 12,
  },
  error: {
    color: theme.colors.danger,
    fontWeight: '800',
  },
  dangerButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#341c1c',
  },
  dangerText: {
    color: theme.colors.danger,
    fontWeight: '900',
  },
});
