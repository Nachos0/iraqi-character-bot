import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '../theme';
import { DirectRoastSettings, getDirectRoastSettings, saveDirectRoastSettings } from '../services/roastSettings';

export function SettingsScreen() {
  const [roastSettings, setRoastSettings] = useState<DirectRoastSettings>({ directRoastMode: false, directRoastLevel: 2 });

  useEffect(() => {
    getDirectRoastSettings().then(setRoastSettings);
  }, []);

  async function updateRoastSettings(next: DirectRoastSettings) {
    setRoastSettings(next);
    await saveDirectRoastSettings(next);
  }

  return (
    <View style={styles.screen}>
      <View style={styles.panel}>
        <Text style={styles.title}>Local-first settings</Text>
        <Text style={styles.row}>Personality: Rough Iraqi</Text>
        <Text style={styles.row}>Memory: Core memories always injected</Text>
        <Text style={styles.row}>Network: Only used to download model when you choose</Text>
        <Text style={styles.row}>Chat API: Disabled</Text>
      </View>

      <View style={styles.panel}>
        <Text style={styles.title}>Direct friend roast mode</Text>
        <Text style={styles.warning}>
          This makes the bot speak rougher directly to you, like a close Iraqi friend. You can turn it off anytime.
        </Text>
        <Pressable
          style={[styles.toggle, roastSettings.directRoastMode && styles.toggleOn]}
          onPress={() => updateRoastSettings({ ...roastSettings, directRoastMode: !roastSettings.directRoastMode })}
        >
          <Text style={[styles.toggleText, roastSettings.directRoastMode && styles.toggleTextOn]}>
            {roastSettings.directRoastMode ? 'Enabled' : 'Disabled'}
          </Text>
        </Pressable>
        <View style={styles.levelRow}>
          {[
            { label: 'Light', value: 1 },
            { label: 'Medium', value: 2 },
            { label: 'Strong', value: 3 },
          ].map((option) => (
            <Pressable
              key={option.value}
              style={[
                styles.levelButton,
                roastSettings.directRoastLevel === option.value && styles.levelButtonActive,
                !roastSettings.directRoastMode && styles.levelButtonDisabled,
              ]}
              disabled={!roastSettings.directRoastMode}
              onPress={() => updateRoastSettings({ directRoastMode: true, directRoastLevel: option.value as 1 | 2 | 3 })}
            >
              <Text style={[styles.levelText, roastSettings.directRoastLevel === option.value && styles.levelTextActive]}>
                {option.label}
              </Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          style={styles.offButton}
          onPress={() => updateRoastSettings({ ...roastSettings, directRoastMode: false })}
        >
          <Text style={styles.offButtonText}>Turn off roast mode</Text>
        </Pressable>
      </View>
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
  title: {
    color: theme.colors.text,
    fontSize: 22,
    fontWeight: '900',
  },
  row: {
    color: theme.colors.muted,
    fontSize: 15,
    lineHeight: 21,
  },
  warning: {
    color: theme.colors.muted,
    fontSize: 13,
    lineHeight: 19,
  },
  toggle: {
    alignSelf: 'flex-start',
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: theme.colors.surface2,
  },
  toggleOn: {
    borderColor: theme.colors.warning,
    backgroundColor: '#2c2412',
  },
  toggleText: {
    color: theme.colors.muted,
    fontWeight: '900',
  },
  toggleTextOn: {
    color: theme.colors.warning,
  },
  levelRow: {
    flexDirection: 'row',
    gap: 8,
  },
  levelButton: {
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: theme.colors.surface2,
  },
  levelButtonActive: {
    borderColor: theme.colors.warning,
  },
  levelButtonDisabled: {
    opacity: 0.4,
  },
  levelText: {
    color: theme.colors.muted,
    fontWeight: '800',
  },
  levelTextActive: {
    color: theme.colors.warning,
  },
  offButton: {
    alignSelf: 'flex-start',
    borderColor: theme.colors.danger,
    borderWidth: 1,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  offButtonText: {
    color: theme.colors.danger,
    fontWeight: '900',
  },
});
