import * as FileSystem from 'expo-file-system/legacy';
import { ModelMetadata } from '../types';
import { getDb } from '../storage/database';

const MODEL_DIR = `${FileSystem.documentDirectory}models/gemma/`;

export async function getInstalledModel() {
  const db = await getDb();
  return db.getFirstAsync<ModelMetadata>('SELECT * FROM model_metadata LIMIT 1');
}

export async function installModelFromUrl(url: string, onProgress?: (progress: number) => void) {
  await FileSystem.makeDirectoryAsync(MODEL_DIR, { intermediates: true });
  const target = `${MODEL_DIR}gemma-local.task`;

  const download = FileSystem.createDownloadResumable(
    url,
    target,
    {},
    (progress) => {
      const total = progress.totalBytesExpectedToWrite || 1;
      onProgress?.(progress.totalBytesWritten / total);
    },
  );

  const result = await download.downloadAsync();
  if (!result?.uri) throw new Error('Model download failed');

  const metadata: ModelMetadata = {
    id: 'gemma-local',
    displayName: 'Gemma Local',
    version: '1.0.0',
    installedAt: Date.now(),
    modelPath: result.uri,
  };

  await saveModelMetadata(metadata);
  return metadata;
}

export async function saveSideLoadedModel(path: string) {
  const metadata: ModelMetadata = {
    id: 'gemma-local',
    displayName: 'Gemma Local',
    version: '1.0.0',
    installedAt: Date.now(),
    modelPath: path,
  };
  await saveModelMetadata(metadata);
  return metadata;
}

export async function removeInstalledModel() {
  const db = await getDb();
  await db.runAsync('DELETE FROM model_metadata');
}

async function saveModelMetadata(metadata: ModelMetadata) {
  const db = await getDb();
  await db.runAsync('DELETE FROM model_metadata');
  await db.runAsync(
    `INSERT INTO model_metadata (id, displayName, version, installedAt, modelPath, checksum)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      metadata.id,
      metadata.displayName,
      metadata.version,
      metadata.installedAt,
      metadata.modelPath,
      metadata.checksum || null,
    ],
  );
}
