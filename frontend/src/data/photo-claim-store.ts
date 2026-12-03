import { createEmptyLedger, type PhotoClaimLedger } from '@/domain/photo-claim'

/** 照片领用台账的本地持久化。与 entries 的通用 CRUD 数据分开保存。 */
export const PHOTO_CLAIM_STORAGE_KEY = 'field-patrol:photo-claims'

export interface LedgerStorage {
  read(): PhotoClaimLedger | null
  write(ledger: PhotoClaimLedger): void
  clear(): void
}

function cloneLedger(ledger: PhotoClaimLedger): PhotoClaimLedger {
  return JSON.parse(JSON.stringify(ledger)) as PhotoClaimLedger
}

export class MemoryLedgerStorage implements LedgerStorage {
  private data: PhotoClaimLedger | null = null

  read(): PhotoClaimLedger | null {
    return this.data ? cloneLedger(this.data) : null
  }

  write(ledger: PhotoClaimLedger): void {
    this.data = cloneLedger(ledger)
  }

  clear(): void {
    this.data = null
  }
}

export const localStorageLedgerStorage: LedgerStorage = {
  read() {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const raw = window.localStorage.getItem(PHOTO_CLAIM_STORAGE_KEY)
    if (!raw) return null
    try {
      return JSON.parse(raw) as PhotoClaimLedger
    } catch {
      return null
    }
  },
  write(ledger) {
    if (typeof window === 'undefined' || !window.localStorage) return
    window.localStorage.setItem(PHOTO_CLAIM_STORAGE_KEY, JSON.stringify(ledger))
  },
  clear() {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(PHOTO_CLAIM_STORAGE_KEY)
    }
  },
}

export function loadOrCreateLedger(storage: LedgerStorage = localStorageLedgerStorage): PhotoClaimLedger {
  return storage.read() ?? createEmptyLedger()
}
