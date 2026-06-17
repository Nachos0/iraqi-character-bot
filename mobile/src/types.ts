export type MemoryType =
  | 'core'
  | 'person'
  | 'preference'
  | 'project'
  | 'situation'
  | 'timeline'
  | 'private_note';

export type Memory = {
  id: string;
  type: MemoryType;
  title: string;
  summary: string;
  tags: string;
  importance: number;
  pinned: boolean;
  private: boolean;
  createdAt: number;
  updatedAt: number;
  lastUsedAt: number | null;
};

export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
};

export type MemoryDraft = Omit<Memory, 'id' | 'createdAt' | 'updatedAt' | 'lastUsedAt'>;

export type ModelMetadata = {
  id: string;
  displayName: string;
  version: string;
  installedAt: number;
  modelPath: string;
  checksum?: string;
};
