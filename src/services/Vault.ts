import { openDB, IDBPDatabase } from 'idb';
import * as pdfjs from 'pdfjs-dist';
import mammoth from 'mammoth';

pdfjs.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;

export interface DNARule {
  id: string;
  trigger: string;
  constraint: string;
  priority: number;
}

export interface VaultFile {
  id: string;
  name: string;
  content: string;
  type: string;
  timestamp: number;
}

export class Vault {
  private dbPromise: Promise<IDBPDatabase>;

  constructor() {
    this.dbPromise = openDB('EngineVaultDB', 1, {
      upgrade(db) {
        db.createObjectStore('dnaRules', { keyPath: 'id' });
        db.createObjectStore('files', { keyPath: 'id' });
        db.createObjectStore('logs', { keyPath: 'id' });
      },
    });
  }

  async saveDNARule(rule: DNARule) {
    const db = await this.dbPromise;
    await db.put('dnaRules', rule);
  }

  async getDNARules(): Promise<DNARule[]> {
    const db = await this.dbPromise;
    return db.getAll('dnaRules');
  }

  async uploadFile(file: File): Promise<VaultFile> {
    const content = await this.extractText(file);
    const vaultFile: VaultFile = {
      id: `file_${Date.now()}`,
      name: file.name,
      content,
      type: file.type,
      timestamp: Date.now(),
    };
    const db = await this.dbPromise;
    await db.put('files', vaultFile);
    return vaultFile;
  }

  async getFiles(): Promise<VaultFile[]> {
    const db = await this.dbPromise;
    return db.getAll('files');
  }

  async getFileById(id: string): Promise<VaultFile | undefined> {
    const db = await this.dbPromise;
    return db.get('files', id);
  }

  private async extractText(file: File): Promise<string> {
    if (file.type === 'application/pdf') {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
      let text = '';
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        text += content.items.map((item: any) => item.str).join(' ') + '\n';
      }
      return text;
    } else if (file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer });
      return result.value;
    } else {
      return await file.text();
    }
  }

  async logEvent(event: any) {
    const db = await this.dbPromise;
    const log = { id: `log_${Date.now()}`, ...event, timestamp: Date.now() };
    await db.put('logs', log);
    
    // Auto-compact: keep only last 1000 logs
    const allLogs = await db.getAll('logs');
    if (allLogs.length > 1000) {
      const toDelete = allLogs.slice(0, allLogs.length - 1000);
      for (const log of toDelete) await db.delete('logs', log.id);
    }
  }
}

export const vault = new Vault();
