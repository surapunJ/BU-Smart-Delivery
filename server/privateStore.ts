import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { isValidResourceId, sanitizeText } from './security.ts';

export interface SystemSettingsRecord {
  notificationsEnabled: boolean;
  maintenanceMode: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface PrivateProofRecord {
  deliveryId: string;
  recipientUid: string;
  recipientName: string;
  signedAt: string;
  fileName: string;
  mimeType: string;
  remark?: string;
}

export interface PrivateAttachmentRecord {
  attachmentId: string;
  deliveryId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  createdAt: string;
}

interface PrivateStoreData {
  settings: SystemSettingsRecord;
  lineLinks: Record<string, { lineUserId: string; updatedAt: string; updatedBy: string }>;
  courierAssignments: Record<string, { courierUid: string; courierName: string; assignedAt: string }>;
  proofs: Record<string, PrivateProofRecord>;
  attachments: Record<string, PrivateAttachmentRecord[]>;
}

const DEFAULT_STORE: PrivateStoreData = {
  settings: {
    notificationsEnabled: false,
    maintenanceMode: false,
  },
  lineLinks: {},
  courierAssignments: {},
  proofs: {},
  attachments: {},
};

export class PrivateDataStore {
  private readonly baseDir: string;
  private readonly storePath: string;
  private readonly filesDir: string;

  constructor(dataDir: string) {
    this.baseDir = path.resolve(dataDir);
    this.storePath = path.resolve(this.baseDir, 'private-store.json');
    this.filesDir = path.resolve(this.baseDir, 'private-files');
    if (
      !this.storePath.startsWith(this.baseDir + path.sep) ||
      !this.filesDir.startsWith(this.baseDir + path.sep)
    ) {
      throw new Error('Invalid private store directory');
    }
    fs.mkdirSync(this.filesDir, { recursive: true });
  }

  private readStore(): PrivateStoreData {
    try {
      if (!fs.existsSync(this.storePath)) {
        return structuredClone(DEFAULT_STORE);
      }
      const parsed = JSON.parse(fs.readFileSync(this.storePath, 'utf8')) as Partial<PrivateStoreData>;
      return {
        settings: {
          notificationsEnabled: Boolean(parsed.settings?.notificationsEnabled),
          maintenanceMode: Boolean(parsed.settings?.maintenanceMode),
          updatedAt: parsed.settings?.updatedAt,
          updatedBy: parsed.settings?.updatedBy,
        },
        lineLinks: parsed.lineLinks ?? {},
        courierAssignments: parsed.courierAssignments ?? {},
        proofs: parsed.proofs ?? {},
        attachments: parsed.attachments ?? {},
      };
    } catch {
      return structuredClone(DEFAULT_STORE);
    }
  }

  private writeStore(data: PrivateStoreData): void {
    const tmpPath = `${this.storePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.storePath);
  }

  getSettings(): SystemSettingsRecord {
    const store = this.readStore();
    return {
      notificationsEnabled: store.settings.notificationsEnabled,
      maintenanceMode: store.settings.maintenanceMode,
    };
  }

  updateSettings(patch: { notificationsEnabled: boolean; maintenanceMode: boolean }, actorUid: string): void {
    const store = this.readStore();
    store.settings = {
      notificationsEnabled: Boolean(patch.notificationsEnabled),
      maintenanceMode: Boolean(patch.maintenanceMode),
      updatedAt: new Date().toISOString(),
      updatedBy: sanitizeText(actorUid, 128),
    };
    this.writeStore(store);
  }

  linkLineUser(uid: string, lineUserId: string, actorUid: string): void {
    if (!isValidResourceId(uid)) throw new Error('Invalid UID');
    const store = this.readStore();
    store.lineLinks[uid] = {
      lineUserId,
      updatedAt: new Date().toISOString(),
      updatedBy: sanitizeText(actorUid, 128),
    };
    this.writeStore(store);
  }

  getLineUserId(uid: string): string | null {
    const store = this.readStore();
    return store.lineLinks[uid]?.lineUserId ?? null;
  }

  recordCourierAssignment(deliveryId: string, courierUid: string, courierName: string): string {
    if (!isValidResourceId(deliveryId) || !isValidResourceId(courierUid)) {
      throw new Error('Invalid resource identifier');
    }
    const store = this.readStore();
    const assignedAt = new Date().toISOString();
    store.courierAssignments[deliveryId] = {
      courierUid,
      courierName: sanitizeText(courierName, 100),
      assignedAt,
    };
    this.writeStore(store);
    return assignedAt;
  }

  savePrivateFile(prefix: string, ext: string, buffer: Buffer): string {
    const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'file';
    const safeExt = ext.replace(/[^a-z0-9]/gi, '').slice(0, 8) || 'bin';
    const fileName = `${safePrefix}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${safeExt}`;
    const targetPath = path.resolve(this.filesDir, fileName);
    if (!targetPath.startsWith(this.filesDir + path.sep)) {
      throw new Error('Invalid file path');
    }
    fs.writeFileSync(targetPath, buffer);
    return fileName;
  }

  readPrivateFileBase64(fileName: string): string | null {
    const baseName = path.basename(fileName);
    const targetPath = path.resolve(this.filesDir, baseName);
    if (!targetPath.startsWith(this.filesDir + path.sep) || !fs.existsSync(targetPath)) {
      return null;
    }
    return fs.readFileSync(targetPath).toString('base64');
  }

  saveProof(record: PrivateProofRecord): void {
    if (!isValidResourceId(record.deliveryId)) throw new Error('Invalid deliveryId');
    const store = this.readStore();
    store.proofs[record.deliveryId] = record;
    this.writeStore(store);
  }

  getProof(deliveryId: string): PrivateProofRecord | null {
    if (!isValidResourceId(deliveryId)) return null;
    const store = this.readStore();
    return store.proofs[deliveryId] ?? null;
  }

  saveAttachmentMeta(record: PrivateAttachmentRecord): void {
    if (!isValidResourceId(record.deliveryId)) throw new Error('Invalid deliveryId');
    const store = this.readStore();
    const list = store.attachments[record.deliveryId] ?? [];
    list.push(record);
    store.attachments[record.deliveryId] = list;
    this.writeStore(store);
  }
}
