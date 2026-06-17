import React, { useEffect, useMemo, useState } from 'react';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChatScreen } from './src/screens/ChatScreen';
import { MemoryScreen } from './src/screens/MemoryScreen';
import { ModelScreen } from './src/screens/ModelScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { initDatabase } from './src/storage/database';
import { theme } from './src/theme';

type TabKey = 'chat' | 'memory' | 'model' | 'settings';

const tabs: Array<{ key: TabKey; label: string }> = [
  { key: 'chat', label: 'Chat' },
  { key: 'memory', label: 'Memory' },
  { key: 'model', label: 'Model' },
  { key: 'settings', label: 'Settings' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('chat');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    initDatabase().finally(() => setReady(true));
  }, []);

  const screen = useMemo(() => {
    if (!ready) return <LoadingScreen />;
    if (activeTab === 'chat') return <ChatScreen onOpenModel={() => setActiveTab('model')} />;
    if (activeTab === 'memory') return <MemoryScreen />;
    if (activeTab === 'model') return <ModelScreen />;
    return <SettingsScreen />;
  }, [activeTab, ready]);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="light" />
        <View style={styles.shell}>
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Iraqi Local</Text>
              <Text style={styles.subtitle}>On-device Gemma, rough Iraqi memory</Text>
            </View>
          </View>

          <View style={styles.content}>{screen}</View>

          <View style={styles.tabBar}>
            {tabs.map((tab) => {
              const selected = tab.key === activeTab;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setActiveTab(tab.key)}
                  style={[styles.tabButton, selected && styles.tabButtonActive]}
                >
                  <Text style={[styles.tabText, selected && styles.tabTextActive]}>{tab.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function LoadingScreen() {
  return (
    <View style={styles.loading}>
      <Text style={styles.loadingText}>Preparing local memory...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  shell: {
    flex: 1,
    backgroundColor: theme.colors.bg,
  },
  header: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderColor: theme.colors.border,
  },
  title: {
    color: theme.colors.text,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 0,
  },
  subtitle: {
    color: theme.colors.muted,
    fontSize: 13,
    marginTop: 3,
  },
  content: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    gap: 8,
    padding: 10,
    borderTopWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  tabButton: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: theme.colors.surface2,
  },
  tabButtonActive: {
    backgroundColor: theme.colors.accent,
  },
  tabText: {
    color: theme.colors.muted,
    fontWeight: '700',
    fontSize: 12,
  },
  tabTextActive: {
    color: theme.colors.onAccent,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: theme.colors.muted,
  },
});
