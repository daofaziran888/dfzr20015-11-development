import { runAction } from '@/api/local-service'
import {
  createInterleavingScenario,
  DEMO_INSPECTION_CODE,
} from '@/domain/photo-claim-scenario'
import {
  actorById,
  confirmPhotoClaim as confirmClaimInDomain,
  confirmPhotoOwnership as confirmOwnershipInDomain,
  createEmptyLedger,
  evaluateInspectionCredential,
  placeUploadReceipt as placeUploadReceiptInDomain,
  recordInspectionSignoff,
  requestPhotoClaim as requestClaimInDomain,
  returnUploadReceipt as returnUploadReceiptInDomain,
  setCurrentActor,
  submitPhoto as submitPhotoInDomain,
  voidPhotoClaim as voidClaimInDomain,
  type ClaimActor,
  type ClaimMutationResult,
  type InspectionCredentialView,
  type PhotoClaimLedger,
  type PlaceUploadReceiptInput,
  type RequestClaimInput,
  type SubmitPhotoInput,
} from '@/domain/photo-claim'
import { listRows, saveRows } from '@/data/local-store'
import { localStorageLedgerStorage, type LedgerStorage } from '@/data/photo-claim-store'
import type { EntryRow } from '@/data/types'

export class PhotoClaimService {
  constructor(private readonly storage: LedgerStorage = localStorageLedgerStorage) {}

  getLedger(): PhotoClaimLedger {
    return this.storage.read() ?? createEmptyLedger()
  }

  private commit<T>(operation: (ledger: PhotoClaimLedger) => T): T {
    const ledger = this.getLedger()
    const result = operation(ledger)
    this.storage.write(ledger)
    return result
  }

  setCurrentActor(actorId: string): ClaimActor {
    return this.commit((ledger) => setCurrentActor(ledger, actorId))
  }

  submitPhoto(input: SubmitPhotoInput): ClaimMutationResult {
    return this.commit((ledger) => submitPhotoInDomain(ledger, input))
  }

  placeUploadReceipt(input: PlaceUploadReceiptInput): ClaimMutationResult {
    return this.commit((ledger) => placeUploadReceiptInDomain(ledger, input))
  }

  returnUploadReceipt(receiptId: string): ClaimMutationResult {
    return this.commit((ledger) => returnUploadReceiptInDomain(ledger, receiptId))
  }

  requestClaim(input: RequestClaimInput): ClaimMutationResult {
    return this.commit((ledger) => requestClaimInDomain(ledger, input))
  }

  confirmClaim(claimId: string, actor?: ClaimActor): ClaimMutationResult {
    return this.commit((ledger) => confirmClaimInDomain(ledger, claimId, actor))
  }

  confirmOwnership(input: RequestClaimInput): ClaimMutationResult {
    return this.commit((ledger) => confirmOwnershipInDomain(ledger, input))
  }

  voidClaim(claimId: string, actor: ClaimActor, reason?: string): ClaimMutationResult {
    return this.commit((ledger) => voidClaimInDomain(ledger, claimId, actor, reason))
  }

  evaluateInspection(inspection: EntryRow): InspectionCredentialView {
    return evaluateInspectionCredential(this.getLedger(), inspection)
  }

  evaluateInspectionCredential(inspection: EntryRow): InspectionCredentialView {
    return this.evaluateInspection(inspection)
  }

  ensureDemoInspection(code: string = DEMO_INSPECTION_CODE): EntryRow {
    const rows = listRows('inspection')
    const existing = rows.find((row) => String(row['登记编号'] ?? '') === code)
    if (existing) return existing

    const id = Math.max(0, ...rows.map((row) => Number(row.id) || 0)) + 1
    const row: EntryRow = {
      id,
      status: '待确认',
      pending: true,
      abnormal: false,
      巡检日期: '2026-12-03',
      作物阶段: '灌浆期',
      长势评分: '良',
      现场照片: '田间现场照片.jpg',
      登记编号: code,
      负责人: '李四',
      生效版本: 'v1.0',
      备注说明: '交错演练待签巡检：核对同名照片来源与同一拍摄凭据的两次领用',
    }
    saveRows('inspection', [...rows, row])
    return row
  }

  /** 首次打开时播种题述交错台账；已有台账不会被覆盖。 */
  ensureInitialScenario(): PhotoClaimLedger {
    const existing = this.storage.read()
    if (existing) return existing
    return this.loadScenario()
  }

  loadScenario(): PhotoClaimLedger {
    const inspection = this.ensureDemoInspection()
    const ledger = createInterleavingScenario(Number(inspection.id), String(inspection['登记编号']))
    this.storage.write(ledger)
    return ledger
  }

  resetLedger(): PhotoClaimLedger {
    const currentActorId = this.getLedger().currentActorId
    const ledger = createEmptyLedger(currentActorId)
    this.storage.write(ledger)
    return ledger
  }

  signInspection(inspectionId: number, actorId?: string): ClaimMutationResult {
    const row = listRows('inspection').find((item) => Number(item.id) === inspectionId)
    if (!row) {
      return { ok: false, message: `没有找到编号为 ${inspectionId} 的巡检记录` }
    }

    const ledger = this.getLedger()
    const actor = actorById(actorId ?? ledger.currentActorId)
    if (!actor.canClaim) {
      return { ok: false, code: 'PERMISSION_DENIED', message: `${actor.name} 没有照片领用与巡检签收权限` }
    }

    // 历史已签收记录保持幂等，不要求补造新台账凭据。
    if (row.status === '已确认') {
      const action = runAction('inspection', inspectionId, '提交巡检')
      return {
        ok: action.ok,
        message: action.ok ? `巡检 ${String(row['登记编号'] ?? inspectionId)} 已处于签收完成状态` : action.message,
      }
    }

    const prepared = recordInspectionSignoff(ledger, row, actor)
    if (!prepared.ok) {
      this.storage.write(ledger)
      return prepared
    }

    this.storage.write(ledger)
    const action = runAction('inspection', inspectionId, '提交巡检')
    if (!action.ok) {
      return { ...prepared, ok: false, message: action.message }
    }
    return { ...prepared, message: `${prepared.message}；${action.message}` }
  }
}

export const photoClaimService = new PhotoClaimService()
