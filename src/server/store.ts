import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { MongoClient, type Collection } from 'mongodb';
import {
  createInitialProfile,
  type PersistedRunState,
  type PersistedUserProfile,
  type PersistedWorldState,
} from '../shared/saveRules.ts';

export interface StoredUserRecord extends PersistedUserProfile {
  id: string;
  usernameLower: string;
  passwordHash: string;
}

export interface StoredSessionRecord {
  tokenHash: string;
  userId: string;
  username: string;
  createdAt: string;
  lastActivityAt: string;
  expiresAt: string;
  expiresAtDate?: Date;
}

export type StorageMode = 'mongodb-atlas' | 'local-file-fallback';

export class DuplicateUsernameError extends Error {
  constructor() {
    super('Ese nombre de usuario ya está registrado.');
    this.name = 'DuplicateUsernameError';
  }
}

export class DatabaseConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DatabaseConfigError';
  }
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const LOCAL_DB_PATH = path.join(DATA_DIR, 'triangul0-users.json');
const LOCAL_SESSIONS_PATH = path.join(DATA_DIR, 'triangul0-sessions.json');

interface GlobalMongoCache {
  clientPromise?: Promise<MongoClient>;
  indexesReady?: boolean;
  sessionIndexesReady?: boolean;
}

const globalForMongo = globalThis as unknown as {
  __triangul0MongoCache?: GlobalMongoCache;
};

function getMongoCache(): GlobalMongoCache {
  if (!globalForMongo.__triangul0MongoCache) {
    globalForMongo.__triangul0MongoCache = {};
  }
  return globalForMongo.__triangul0MongoCache;
}

function getValidMongoUri(): string | null {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) return null;
  if (uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://')) {
    return uri;
  }
  return null;
}

export function getStorageMode(): StorageMode {
  const validUri = getValidMongoUri();
  if (validUri) {
    return 'mongodb-atlas';
  }
  if (process.env.VERCEL === '1') {
    throw new DatabaseConfigError(
      'MONGODB_URI debe ser una cadena válida que empiece con mongodb:// o mongodb+srv:// en Vercel.',
    );
  }
  return 'local-file-fallback';
}

async function getMongoCollection(): Promise<Collection<StoredUserRecord>> {
  const uri = getValidMongoUri();
  if (!uri) {
    throw new DatabaseConfigError('MONGODB_URI no tiene un formato válido.');
  }
  const cache = getMongoCache();
  if (!cache.clientPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    cache.clientPromise = client.connect();
  }
  const client = await cache.clientPromise;
  const dbName = process.env.MONGODB_DB?.trim() || undefined;
  const db = dbName ? client.db(dbName) : client.db();
  const collection = db.collection<StoredUserRecord>('users');
  if (!cache.indexesReady) {
    await collection.createIndex({ usernameLower: 1 }, { unique: true });
    await collection.createIndex({ id: 1 }, { unique: true });
    cache.indexesReady = true;
  }
  return collection;
}

async function getMongoSessionsCollection(): Promise<Collection<StoredSessionRecord>> {
  const uri = getValidMongoUri();
  if (!uri) {
    throw new DatabaseConfigError('MONGODB_URI no tiene un formato válido.');
  }
  const cache = getMongoCache();
  if (!cache.clientPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    cache.clientPromise = client.connect();
  }
  const client = await cache.clientPromise;
  const dbName = process.env.MONGODB_DB?.trim() || undefined;
  const db = dbName ? client.db(dbName) : client.db();
  const collection = db.collection<StoredSessionRecord>('sessions');
  if (!cache.sessionIndexesReady) {
    await collection.createIndex({ tokenHash: 1 }, { unique: true });
    await collection.createIndex({ expiresAtDate: 1 }, { expireAfterSeconds: 0 });
    cache.sessionIndexesReady = true;
  }
  return collection;
}

let fileWriteQueue: Promise<void> = Promise.resolve();

async function readLocalUsers(): Promise<StoredUserRecord[]> {
  try {
    const content = await fs.readFile(LOCAL_DB_PATH, 'utf8');
    const parsed = JSON.parse(content);
    return Array.isArray(parsed) ? (parsed as StoredUserRecord[]) : [];
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') {
      return [];
    }
    throw err;
  }
}

async function writeLocalUsers(users: StoredUserRecord[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempPath = `${LOCAL_DB_PATH}.${process.pid}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(users, null, 2), { mode: 0o600 });
  await fs.rename(tempPath, LOCAL_DB_PATH);
}

function enqueueLocalMutation<T>(fn: () => Promise<T>): Promise<T> {
  const next = fileWriteQueue.then(fn, fn);
  fileWriteQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export function sanitizePublicProfile(record: StoredUserRecord): PersistedUserProfile {
  return {
    username: record.username,
    world: record.world,
    savedRun: record.savedRun,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export async function findUserByUsername(username: string): Promise<StoredUserRecord | null> {
  const usernameLower = username.trim().toLowerCase();
  const mode = getStorageMode();
  if (mode === 'mongodb-atlas') {
    const col = await getMongoCollection();
    const doc = await col.findOne({ usernameLower });
    return doc ?? null;
  }
  const users = await readLocalUsers();
  return users.find((u) => u.usernameLower === usernameLower) ?? null;
}

export async function findUserById(id: string): Promise<StoredUserRecord | null> {
  const mode = getStorageMode();
  if (mode === 'mongodb-atlas') {
    const col = await getMongoCollection();
    const doc = await col.findOne({ id });
    return doc ?? null;
  }
  const users = await readLocalUsers();
  return users.find((u) => u.id === id) ?? null;
}

export async function createUserAccount(
  username: string,
  passwordHash: string,
): Promise<StoredUserRecord> {
  const baseProfile = createInitialProfile(username);
  const record: StoredUserRecord = {
    ...baseProfile,
    id: crypto.randomUUID(),
    usernameLower: username.trim().toLowerCase(),
    passwordHash,
  };

  const mode = getStorageMode();
  if (mode === 'mongodb-atlas') {
    const col = await getMongoCollection();
    try {
      await col.insertOne(record);
      return record;
    } catch (err) {
      if (typeof err === 'object' && err !== null && 'code' in err && (err as { code?: number }).code === 11000) {
        throw new DuplicateUsernameError();
      }
      throw err;
    }
  }

  return enqueueLocalMutation(async () => {
    const users = await readLocalUsers();
    if (users.some((u) => u.usernameLower === record.usernameLower)) {
      throw new DuplicateUsernameError();
    }
    users.push(record);
    await writeLocalUsers(users);
    return record;
  });
}

export async function updateUserGameState(
  userId: string,
  world: PersistedWorldState,
  savedRun: PersistedRunState,
): Promise<StoredUserRecord | null> {
  const updatedAt = new Date().toISOString();
  const mode = getStorageMode();

  if (mode === 'mongodb-atlas') {
    const col = await getMongoCollection();
    const res = await col.findOneAndUpdate(
      { id: userId },
      { $set: { world, savedRun, updatedAt } },
      { returnDocument: 'after' },
    );
    return res ?? null;
  }

  return enqueueLocalMutation(async () => {
    const users = await readLocalUsers();
    const idx = users.findIndex((u) => u.id === userId);
    if (idx === -1) return null;
    users[idx] = {
      ...users[idx],
      world,
      savedRun,
      updatedAt,
    };
    await writeLocalUsers(users);
    return users[idx];
  });
}

async function readLocalSessions(): Promise<StoredSessionRecord[]> {
  try {
    const content = await fs.readFile(LOCAL_SESSIONS_PATH, 'utf8');
    const parsed = JSON.parse(content);
    return Array.isArray(parsed) ? (parsed as StoredSessionRecord[]) : [];
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') {
      return [];
    }
    throw err;
  }
}

async function writeLocalSessions(sessions: StoredSessionRecord[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempPath = `${LOCAL_SESSIONS_PATH}.${process.pid}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(sessions, null, 2), { mode: 0o600 });
  await fs.rename(tempPath, LOCAL_SESSIONS_PATH);
}

export async function createSessionRecord(
  tokenHash: string,
  userId: string,
  username: string,
  ttlMs: number,
): Promise<StoredSessionRecord> {
  const now = Date.now();
  const expiresAtMs = now + ttlMs;
  const record: StoredSessionRecord = {
    tokenHash,
    userId,
    username,
    createdAt: new Date(now).toISOString(),
    lastActivityAt: new Date(now).toISOString(),
    expiresAt: new Date(expiresAtMs).toISOString(),
    expiresAtDate: new Date(expiresAtMs),
  };

  const mode = getStorageMode();
  if (mode === 'mongodb-atlas') {
    const col = await getMongoSessionsCollection();
    await col.insertOne(record);
    return record;
  }

  return enqueueLocalMutation(async () => {
    const sessions = await readLocalSessions();
    const nowIso = new Date(now).toISOString();
    const active = sessions.filter((s) => s && typeof s.expiresAt === 'string' && s.expiresAt > nowIso);
    const { expiresAtDate: _unused, ...localRecord } = record;
    active.push(localRecord);
    // Keep local file bounded
    const trimmed = active.slice(-500);
    await writeLocalSessions(trimmed);
    return localRecord;
  });
}

export async function findSessionByTokenHash(tokenHash: string): Promise<StoredSessionRecord | null> {
  if (!tokenHash) return null;
  const nowIso = new Date().toISOString();
  const mode = getStorageMode();
  if (mode === 'mongodb-atlas') {
    const col = await getMongoSessionsCollection();
    const doc = await col.findOne({ tokenHash });
    if (!doc) return null;
    if (typeof doc.expiresAt !== 'string' || doc.expiresAt <= nowIso) {
      await col.deleteOne({ tokenHash }).catch(() => undefined);
      return null;
    }
    return doc;
  }

  const sessions = await readLocalSessions();
  const match = sessions.find((s) => s && s.tokenHash === tokenHash);
  if (!match) return null;
  if (typeof match.expiresAt !== 'string' || match.expiresAt <= nowIso) {
    return null;
  }
  return match;
}

export async function touchSessionRecord(tokenHash: string, ttlMs: number): Promise<void> {
  if (!tokenHash) return;
  const now = Date.now();
  const expiresAtMs = now + ttlMs;
  const lastActivityAt = new Date(now).toISOString();
  const expiresAt = new Date(expiresAtMs).toISOString();
  const mode = getStorageMode();

  if (mode === 'mongodb-atlas') {
    const col = await getMongoSessionsCollection();
    await col.updateOne(
      { tokenHash },
      { $set: { lastActivityAt, expiresAt, expiresAtDate: new Date(expiresAtMs) } },
    );
    return;
  }

  await enqueueLocalMutation(async () => {
    const sessions = await readLocalSessions();
    const idx = sessions.findIndex((s) => s && s.tokenHash === tokenHash);
    if (idx === -1) return;
    sessions[idx] = {
      ...sessions[idx],
      lastActivityAt,
      expiresAt,
    };
    await writeLocalSessions(sessions);
  });
}

export async function deleteSessionByTokenHash(tokenHash: string): Promise<void> {
  if (!tokenHash) return;
  const mode = getStorageMode();
  if (mode === 'mongodb-atlas') {
    const col = await getMongoSessionsCollection();
    await col.deleteOne({ tokenHash });
    return;
  }

  await enqueueLocalMutation(async () => {
    const sessions = await readLocalSessions();
    const next = sessions.filter((s) => s && s.tokenHash !== tokenHash);
    if (next.length !== sessions.length) {
      await writeLocalSessions(next);
    }
  });
}

