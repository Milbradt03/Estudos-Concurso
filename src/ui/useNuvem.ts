import { useSyncExternalStore } from 'react';
import { assinar, lerEstado } from '../core/sync/nuvem';

export function useNuvem() {
  return useSyncExternalStore(assinar, lerEstado, lerEstado);
}
