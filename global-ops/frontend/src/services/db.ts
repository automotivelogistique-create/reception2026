import Dexie from 'dexie';
import type { GlobalOpsCacheRecord } from '../types/cache';

export class GlobalOpsDB extends Dexie {
  cache!: Dexie.Table<GlobalOpsCacheRecord, string>;

  constructor() {
    super('GlobalOpsCacheDB');
    this.version(1).stores({
      cache: '&key, entity_type, last_updated',
    });
  }
}

export const db = new GlobalOpsDB();
export default db;
