import React, { useEffect, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { addMemory, deleteMemory, listMemories, updateMemory } from '../storage/database';
import { Memory, MemoryDraft, MemoryType } from '../types';
import { theme } from '../theme';

const memoryTypes: MemoryType[] = ['core', 'person', 'preference', 'project', 'situation', 'timeline', 'private_note'];

const emptyDraft: MemoryDraft = {
  type: 'core',
  title: '',
  summary: '',
  tags: 'user,core',
  importance: 8,
  pinned: true,
  private: false,
};

export function MemoryScreen() {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [type, setType] = useState<MemoryType | 'all'>('all');
  const [editing, setEditing] = useState<Memory | null>(null);
  const [draft, setDraft] = useState<MemoryDraft>(emptyDraft);

  useEffect(() => {
    refresh();
  }, [type]);

  async function refresh() {
    setMemories(await listMemories(type === 'all' ? undefined : type));
  }

  function openAdd() {
    setEditing(null);
    setDraft(emptyDraft);
  }

  function openEdit(memory: Memory) {
    setEditing(memory);
    setDraft({
      type: memory.type,
      title: memory.title,
      summary: memory.summary,
      tags: memory.tags,
      importance: memory.importance,
      pinned: memory.pinned,
      private: memory.private,
    });
  }

  async function save() {
    if (!draft.title.trim() || !draft.summary.trim()) return;
    if (editing) {
      await updateMemory({ ...editing, ...draft });
    } else {
      await addMemory(draft);
    }
    setEditing(null);
    setDraft(emptyDraft);
    await refresh();
  }

  async function remove(memory: Memory) {
    await deleteMemory(memory.id);
    await refresh();
  }

  const modalOpen = editing !== null || draft.title !== emptyDraft.title || draft.summary !== emptyDraft.summary;

  return (
    <View style={styles.screen}>
      <View style={styles.filters}>
        {(['all', ...memoryTypes] as Array<MemoryType | 'all'>).map((item) => (
          <Pressable key={item} onPress={() => setType(item)} style={[styles.filter, type === item && styles.filterActive]}>
            <Text style={[styles.filterText, type === item && styles.filterTextActive]}>{item}</Text>
          </Pressable>
        ))}
      </View>

      <FlatList
        data={memories}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => <MemoryCard memory={item} onEdit={() => openEdit(item)} onDelete={() => remove(item)} />}
        ListEmptyComponent={<Text style={styles.empty}>No memories here yet.</Text>}
      />

      <Pressable style={styles.addButton} onPress={openAdd}>
        <Text style={styles.addButtonText}>Add Memory</Text>
      </Pressable>

      <Modal visible={modalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>{editing ? 'Edit memory' : 'Add memory'}</Text>

            <View style={styles.typeGrid}>
              {memoryTypes.map((item) => (
                <Pressable key={item} onPress={() => setDraft({ ...draft, type: item })} style={[styles.typePill, draft.type === item && styles.typePillActive]}>
                  <Text style={[styles.typePillText, draft.type === item && styles.typePillTextActive]}>{item}</Text>
                </Pressable>
              ))}
            </View>

            <TextInput value={draft.title} onChangeText={(title) => setDraft({ ...draft, title })} placeholder="Title" placeholderTextColor={theme.colors.faint} style={styles.field} />
            <TextInput value={draft.summary} onChangeText={(summary) => setDraft({ ...draft, summary })} placeholder="Summary" placeholderTextColor={theme.colors.faint} style={[styles.field, styles.textArea]} multiline />
            <TextInput value={draft.tags} onChangeText={(tags) => setDraft({ ...draft, tags })} placeholder="tags, comma, separated" placeholderTextColor={theme.colors.faint} style={styles.field} />

            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Pinned/core</Text>
              <Switch value={draft.pinned} onValueChange={(pinned) => setDraft({ ...draft, pinned })} />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Private</Text>
              <Switch value={draft.private} onValueChange={(isPrivate) => setDraft({ ...draft, private: isPrivate })} />
            </View>

            <View style={styles.actions}>
              <Pressable style={styles.secondaryButton} onPress={() => { setEditing(null); setDraft(emptyDraft); }}>
                <Text style={styles.secondaryText}>Cancel</Text>
              </Pressable>
              <Pressable style={styles.primaryButton} onPress={save}>
                <Text style={styles.primaryText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function MemoryCard({ memory, onEdit, onDelete }: { memory: Memory; onEdit: () => void; onDelete: () => void }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <Text style={styles.cardType}>{memory.type}</Text>
        {memory.pinned && <Text style={styles.pinned}>PINNED</Text>}
      </View>
      <Text style={styles.cardTitle}>{memory.title}</Text>
      <Text style={styles.cardSummary}>{memory.summary}</Text>
      <Text style={styles.cardMeta}>{memory.tags}</Text>
      <View style={styles.cardActions}>
        <Pressable onPress={onEdit} style={styles.cardAction}>
          <Text style={styles.cardActionText}>Edit</Text>
        </Pressable>
        <Pressable onPress={onDelete} style={styles.cardActionDanger}>
          <Text style={styles.cardActionDangerText}>Delete</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 12,
    borderBottomWidth: 1,
    borderColor: theme.colors.border,
  },
  filter: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: theme.colors.surface2,
  },
  filterActive: {
    backgroundColor: theme.colors.accent,
  },
  filterText: {
    color: theme.colors.muted,
    fontSize: 12,
    fontWeight: '800',
  },
  filterTextActive: {
    color: theme.colors.onAccent,
  },
  list: {
    padding: 14,
    gap: 12,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 14,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  cardType: {
    color: theme.colors.accent,
    fontSize: 12,
    fontWeight: '900',
  },
  pinned: {
    color: theme.colors.onAccent,
    backgroundColor: theme.colors.accent,
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    fontSize: 10,
    fontWeight: '900',
  },
  cardTitle: {
    color: theme.colors.text,
    fontSize: 17,
    fontWeight: '900',
  },
  cardSummary: {
    color: theme.colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },
  cardMeta: {
    color: theme.colors.faint,
    fontSize: 12,
    marginTop: 10,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  cardAction: {
    backgroundColor: theme.colors.surface2,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  cardActionText: {
    color: theme.colors.text,
    fontWeight: '800',
  },
  cardActionDanger: {
    backgroundColor: '#341c1c',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  cardActionDangerText: {
    color: theme.colors.danger,
    fontWeight: '800',
  },
  addButton: {
    margin: 12,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: theme.colors.accent,
  },
  addButtonText: {
    color: theme.colors.onAccent,
    fontWeight: '900',
  },
  empty: {
    color: theme.colors.muted,
    textAlign: 'center',
    paddingTop: 60,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  modal: {
    backgroundColor: theme.colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    gap: 12,
  },
  modalTitle: {
    color: theme.colors.text,
    fontSize: 22,
    fontWeight: '900',
  },
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  typePill: {
    backgroundColor: theme.colors.surface2,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  typePillActive: {
    backgroundColor: theme.colors.accent,
  },
  typePillText: {
    color: theme.colors.muted,
    fontSize: 12,
    fontWeight: '800',
  },
  typePillTextActive: {
    color: theme.colors.onAccent,
  },
  field: {
    minHeight: 48,
    color: theme.colors.text,
    backgroundColor: theme.colors.bg,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  textArea: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  switchLabel: {
    color: theme.colors.text,
    fontWeight: '800',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryButton: {
    flex: 1,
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
  primaryButton: {
    flex: 1,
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
});
