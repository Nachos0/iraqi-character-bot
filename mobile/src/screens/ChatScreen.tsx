import React, { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { addMessage, listRecentMessages } from '../storage/database';
import { ChatMessage, Memory } from '../types';
import { theme } from '../theme';
import { buildPrompt } from '../services/promptBuilder';
import { generateLocalReply } from '../services/localGemmaRuntime';
import { extractAndSaveMemories } from '../services/memoryExtractor';
import { DirectRoastSettings, getDirectRoastSettings, saveDirectRoastSettings } from '../services/roastSettings';

type Props = {
  onOpenModel: () => void;
};

export function ChatScreen({ onOpenModel }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [memoryEvents, setMemoryEvents] = useState<Memory[]>([]);
  const [roastSettings, setRoastSettings] = useState<DirectRoastSettings>({ directRoastMode: false, directRoastLevel: 2 });
  const listRef = useRef<FlatList<ChatMessage>>(null);

  useEffect(() => {
    listRecentMessages(40).then(setMessages);
    getDirectRoastSettings().then(setRoastSettings);
  }, []);

  async function updateRoastSettings(next: DirectRoastSettings) {
    setRoastSettings(next);
    await saveDirectRoastSettings(next);
  }

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    setBusy(true);
    setMemoryEvents([]);

    const user = await addMessage('user', text);
    setMessages((current) => [...current, user]);

    const saved = await extractAndSaveMemories(text);
    setMemoryEvents(saved);

    const latestRoastSettings = await getDirectRoastSettings();
    setRoastSettings(latestRoastSettings);
    const prompt = await buildPrompt(text, latestRoastSettings);
    const result = await generateLocalReply(prompt);
    const assistant = await addMessage('assistant', result.text);
    setMessages((current) => [...current, assistant]);
    setBusy(false);

    if (!result.usedLocalModel) {
      onOpenModel();
    }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        renderItem={({ item }) => <MessageBubble message={item} />}
        ListEmptyComponent={<EmptyChat />}
      />

      {memoryEvents.length > 0 && (
        <View style={styles.memoryStrip}>
          {memoryEvents.map((memory) => (
            <Text key={memory.id} style={styles.memoryChip}>
              Memory saved: {memory.title}
            </Text>
          ))}
        </View>
      )}

      {roastSettings.directRoastMode && (
        <View style={styles.roastChip}>
          <Text style={styles.roastChipText}>🔥 Direct friend roast mode ON</Text>
          <Pressable onPress={() => updateRoastSettings({ ...roastSettings, directRoastMode: false })}>
            <Text style={styles.roastOffText}>Turn off</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.roastPanel}>
        <Pressable
          style={[styles.roastToggle, roastSettings.directRoastMode && styles.roastToggleOn]}
          onPress={() => updateRoastSettings({ ...roastSettings, directRoastMode: !roastSettings.directRoastMode })}
        >
          <Text style={[styles.roastToggleText, roastSettings.directRoastMode && styles.roastToggleTextOn]}>
            Direct friend roast mode
          </Text>
        </Pressable>
        <Text style={styles.roastWarning}>
          This makes the bot speak rougher directly to you, like a close Iraqi friend. You can turn it off anytime.
        </Text>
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
      </View>

      <View style={styles.inputRow}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="اكتب شي..."
          placeholderTextColor={theme.colors.faint}
          style={styles.input}
          multiline
        />
        <Pressable style={[styles.sendButton, busy && styles.disabled]} onPress={send} disabled={busy}>
          <Text style={styles.sendText}>{busy ? '...' : 'Send'}</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user';
  return (
    <View style={[styles.messageRow, isUser && styles.messageRowUser]}>
      <View style={[styles.bubble, isUser ? styles.userBubble : styles.botBubble]}>
        <Text style={[styles.bubbleText, isUser && styles.userText]}>{message.content}</Text>
      </View>
    </View>
  );
}

function EmptyChat() {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>Local chat waits for Gemma</Text>
      <Text style={styles.emptyText}>Install the model once, then this chat runs on the phone with local memory.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  list: {
    padding: 16,
    gap: 12,
  },
  messageRow: {
    alignItems: 'flex-start',
  },
  messageRowUser: {
    alignItems: 'flex-end',
  },
  bubble: {
    maxWidth: '84%',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  botBubble: {
    backgroundColor: theme.colors.surface2,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  userBubble: {
    backgroundColor: theme.colors.accent,
  },
  bubbleText: {
    color: theme.colors.text,
    fontSize: 15,
    lineHeight: 21,
  },
  userText: {
    color: theme.colors.onAccent,
    fontWeight: '700',
  },
  memoryStrip: {
    paddingHorizontal: 12,
    paddingBottom: 8,
    gap: 6,
  },
  memoryChip: {
    alignSelf: 'flex-start',
    color: theme.colors.ok,
    backgroundColor: '#12251a',
    borderColor: '#245936',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    fontSize: 12,
    fontWeight: '700',
  },
  roastChip: {
    marginHorizontal: 12,
    marginBottom: 8,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderColor: theme.colors.warning,
    borderWidth: 1,
    backgroundColor: '#2c2412',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  roastChipText: {
    color: theme.colors.warning,
    fontSize: 12,
    fontWeight: '800',
  },
  roastOffText: {
    color: theme.colors.accent,
    fontSize: 12,
    fontWeight: '900',
  },
  roastPanel: {
    paddingHorizontal: 12,
    paddingBottom: 8,
    gap: 7,
  },
  roastToggle: {
    alignSelf: 'flex-start',
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: theme.colors.surface2,
  },
  roastToggleOn: {
    borderColor: theme.colors.warning,
    backgroundColor: '#2c2412',
  },
  roastToggleText: {
    color: theme.colors.muted,
    fontSize: 13,
    fontWeight: '800',
  },
  roastToggleTextOn: {
    color: theme.colors.warning,
  },
  roastWarning: {
    color: theme.colors.muted,
    fontSize: 12,
    lineHeight: 17,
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
    paddingVertical: 6,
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
    fontSize: 12,
    fontWeight: '800',
  },
  levelTextActive: {
    color: theme.colors.warning,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    padding: 12,
    borderTopWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  input: {
    flex: 1,
    maxHeight: 120,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: theme.colors.bg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    color: theme.colors.text,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  sendButton: {
    minWidth: 70,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.accent,
  },
  disabled: {
    opacity: 0.55,
  },
  sendText: {
    color: theme.colors.onAccent,
    fontWeight: '900',
  },
  empty: {
    paddingTop: 100,
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  emptyTitle: {
    color: theme.colors.text,
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
  },
  emptyText: {
    color: theme.colors.muted,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
});
