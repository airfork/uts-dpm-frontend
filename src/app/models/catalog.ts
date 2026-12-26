import type { BatchMapping } from './autogen';

export interface CatalogType {
  id?: number;
  name: string;
  points: number;
  colorId?: number;
}

export interface CatalogGroup {
  id?: number;
  name: string;
  types: CatalogType[];
}

export interface Color {
  id: number;
  name: string;
  code: string;
  hex: string;
  active: boolean;
}

export interface Catalog {
  revision: number;
  groups: CatalogGroup[];
  colors: Color[];
  orphans: BatchMapping[];
}

export interface CatalogInput {
  revision: number;
  base: Catalog;
  groups: CatalogGroup[];
}

export interface CatalogCommand {
  requestId: string;
  status: 'REGISTERED' | 'APPLIED' | 'REJECTED';
  input: CatalogInput;
  reason?: 'STALE' | 'CANCELED' | 'INVALID';
  result?: Catalog;
}
