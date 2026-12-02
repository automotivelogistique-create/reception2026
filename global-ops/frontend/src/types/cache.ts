// Types simplifiés pour le cache offline de Global Ops
export interface GlobalOpsCacheRecord {
  key: string;
  entity_type: 'article' | 'order' | 'backlog_item' | 'production_line' | 'client';
  data: any;
  last_updated: number;
}
