import type { ActionResult, EntryRow } from '@/data/types'

/**
 * 现场照片领用凭据领域模型。
 *
 * 文件名不是照片身份：同一文件名的多笔提交必须同时保留拍摄者、点位、
 * 采集时刻和拍摄凭据。领用确认的唯一性范围是「拍摄凭据 + 点位」，
 * 因此同一照片换到另一个巡检点时必须重新确认归属。
 */

export type ClaimChannel = '手机' | '巡检确认'
export type ClaimStatus = '手机已放行' | '巡检待回执' | '已确认' | '已驳回' | '领用未发生'
export type PhotoStatus = '待认领' | '领用放行' | '确认中' | '已确认归属' | '领用未发生'
export type ReceiptStatus = '待返回' | '已返回' | '待回执' | '已回执' | '未发生'

export interface ClaimActor {
  id: string
  name: string
  role: string
  canClaim: boolean
}

export interface PhotoConfirmationScope {
  scopeKey: string
  pointCode: string
  pointName: string
  inspectionId?: number
  inspectionCode?: string
  claimId: string
  receiptNo: string
  confirmedAt: string
}

export interface PhotoSubmission {
  id: string
  submissionNo: string
  fileName: string
  captureCredential: string
  photographerId: string
  photographerName: string
  pointCode: string
  pointName: string
  capturedAt: string
  capturedInstant: number
  uploadedAt: string
  uploadedInstant: number
  uploadChannel: '手机' | '相册'
  fileSize?: string
  note?: string
  supplementTo?: string
  receiverId?: string
  receiverName?: string
  idempotencyKey?: string
  status: PhotoStatus
  activeClaimId?: string
  confirmations: PhotoConfirmationScope[]
}

export interface PhotoClaim {
  id: string
  claimNo: string
  idempotencyKey?: string
  photoId: string
  captureCredential: string
  fileName: string
  photographerId: string
  photographerName: string
  pointCode: string
  pointName: string
  capturedAt: string
  channel: ClaimChannel
  actor: ClaimActor
  inspectionId?: number
  inspectionCode?: string
  status: ClaimStatus
  scopeKey: string
  pointChanged: boolean
  requestedAt: string
  releasedAt?: string
  confirmedAt?: string
  resolvedAt?: string
  receiptNo?: string
  reason?: string
}

export interface PhotoReceipt {
  id: string
  receiptNo: string
  kind: '上传回执' | '巡检领用回执'
  status: ReceiptStatus
  photoId: string
  fileName: string
  captureCredential: string
  inspectionId?: number
  inspectionCode?: string
  claimId?: string
  createdAt: string
  returnedAt?: string
  placedBy?: ClaimActor
  responsibilityId?: string
  responsibilityName: string
  message?: string
}

export interface InspectionSignoff {
  inspectionId: number
  inspectionCode: string
  actor: ClaimActor
  signedAt: string
  claimIds: string[]
  photoIds: string[]
  receiptNos: string[]
  scopeKeys: string[]
}

export interface PhotoClaimLedger {
  version: 1
  currentActorId: string
  sequence: number
  photos: PhotoSubmission[]
  claims: PhotoClaim[]
  receipts: PhotoReceipt[]
  signoffs: InspectionSignoff[]
  idempotency: Record<string, string>
}

export interface ClaimMutationResult extends ActionResult {
  code?: string
  photo?: PhotoSubmission
  claim?: PhotoClaim
  receipt?: PhotoReceipt
  signoff?: InspectionSignoff
  blockers?: string[]
}

export interface SubmitPhotoInput {
  fileName: string
  photographerId: string
  photographerName: string
  pointCode: string
  pointName: string
  capturedAt: string
  captureCredential?: string
  uploadedAt?: string
  uploadChannel?: '手机' | '相册'
  fileSize?: string
  note?: string
  supplementTo?: string
  receiverId?: string
  receiverName?: string
  idempotencyKey?: string
  uploadReceiptStatus?: '待返回' | '已返回'
}

export interface PlaceUploadReceiptInput {
  photoId: string
  inspectionId: number
  inspectionCode: string
  actor: ClaimActor
  responsibilityId?: string
  responsibilityName?: string
  status?: '待返回' | '已返回'
  idempotencyKey?: string
}

export interface RequestClaimInput {
  photoId?: string
  captureCredential?: string
  channel: ClaimChannel
  actor: ClaimActor
  inspectionId?: number
  inspectionCode?: string
  pointCode?: string
  pointName?: string
  pointChanged?: boolean
  idempotencyKey?: string
}

export interface LaterPhotoView {
  photo: PhotoSubmission
  reason: string
  responsibilityName: string
  alreadyLinked: boolean
}

export interface InspectionCredentialView {
  inspectionId: number
  inspectionCode: string
  inspectionDate: string
  ownerName: string
  row: EntryRow
  claims: PhotoClaim[]
  receipts: PhotoReceipt[]
  confirmedClaims: PhotoClaim[]
  unresolvedClaims: PhotoClaim[]
  pendingReceipts: PhotoReceipt[]
  linkedPhotoIds: string[]
  linkedPhotos: PhotoSubmission[]
  laterPhotos: LaterPhotoView[]
  duplicateScopes: Array<{ scopeKey: string; claims: PhotoClaim[] }>
  blockers: string[]
  canSign: boolean
  hasPhotoEvidence: boolean
  signoff?: InspectionSignoff
}

export const DEFAULT_ACTOR_ID = 'inspector-li'

export const CLAIM_ACTORS: ClaimActor[] = [
  { id: 'inspector-zhang', name: '张三', role: '原采集者 / 巡检员', canClaim: true },
  { id: 'inspector-li', name: '李四', role: '接班人 / 巡检员', canClaim: true },
  { id: 'inspector-wang', name: '王五', role: '田间巡检员', canClaim: true },
  { id: 'viewer-zhao', name: '赵六', role: '相册上传员（无领用权限）', canClaim: false },
]

const PENDING_CLAIM_STATUSES: ClaimStatus[] = ['手机已放行', '巡检待回执']
const PENDING_PHOTO_STATUSES: PhotoStatus[] = ['待认领', '领用放行', '确认中']

export function actorById(id: string | undefined): ClaimActor {
  return CLAIM_ACTORS.find((actor) => actor.id === id) ?? CLAIM_ACTORS[1]
}

export function createEmptyLedger(currentActorId: string = DEFAULT_ACTOR_ID): PhotoClaimLedger {
  return {
    version: 1,
    currentActorId: currentActorId || DEFAULT_ACTOR_ID,
    sequence: 0,
    photos: [],
    claims: [],
    receipts: [],
    signoffs: [],
    idempotency: {},
  }
}

export function nowText(date: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

export function normalizeMoment(value: string): string {
  const text = value.trim().replace('T', ' ')
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return `${text} 00:00:00`
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(text)) return `${text}:00`
  return text
}

export function momentInstant(value: string | undefined): number {
  if (!value) return 0
  const normalized = normalizeMoment(value)
  const time = Date.parse(normalized.replace(' ', 'T'))
  return Number.isNaN(time) ? 0 : time
}

export function fileNameKey(fileName: string): string {
  return fileName.trim().toLowerCase()
}

export function pointKey(pointCode: string): string {
  return pointCode.trim().toUpperCase().replace(/^PLOT[-_\s]*/, '').replace(/\s+/g, '')
}

export function scopeKeyFor(captureCredential: string, pointCode: string): string {
  return `${captureCredential.trim()}@${pointKey(pointCode)}`
}

export function isPendingClaim(status: ClaimStatus): boolean {
  return PENDING_CLAIM_STATUSES.includes(status)
}

export function isPendingHandoverPhoto(photo: PhotoSubmission): boolean {
  return PENDING_PHOTO_STATUSES.includes(photo.status)
}

export function visiblePhotos(ledger: PhotoClaimLedger, actor: ClaimActor): PhotoSubmission[] {
  if (actor.canClaim) return [...ledger.photos]
  return ledger.photos.filter(
    (photo) => photo.photographerId === actor.id && isPendingHandoverPhoto(photo),
  )
}

export function sameNameGroups(ledger: PhotoClaimLedger): Map<string, PhotoSubmission[]> {
  const groups = new Map<string, PhotoSubmission[]>()
  for (const photo of ledger.photos) {
    const key = fileNameKey(photo.fileName)
    const group = groups.get(key) ?? []
    group.push(photo)
    groups.set(key, group)
  }
  return groups
}

export function findPhoto(ledger: PhotoClaimLedger, photoId?: string): PhotoSubmission | undefined {
  return ledger.photos.find((photo) => photo.id === photoId)
}

export function findClaim(ledger: PhotoClaimLedger, claimId: string): PhotoClaim | undefined {
  return ledger.claims.find((claim) => claim.id === claimId)
}

export function findConfirmedScope(
  ledger: PhotoClaimLedger,
  scopeKey: string,
  excludeClaimId?: string,
): PhotoClaim | undefined {
  return ledger.claims.find(
    (claim) =>
      claim.status === '已确认' &&
      claim.scopeKey === scopeKey &&
      claim.id !== excludeClaimId,
  )
}

function nextId(ledger: PhotoClaimLedger, prefix: string): string {
  ledger.sequence += 1
  return `${prefix}-${String(ledger.sequence).padStart(6, '0')}`
}

function fail(message: string, code = 'VALIDATION_FAILED', blockers?: string[]): ClaimMutationResult {
  return { ok: false, message, code, blockers }
}

function requireText(value: string | undefined, label: string): string | undefined {
  const text = value?.trim() ?? ''
  return text ? text : label
}

function idempotent<T extends { id: string }>(
  ledger: PhotoClaimLedger,
  key: string | undefined,
  prefix: string,
  collection: T[],
): T | undefined {
  if (!key) return undefined
  const mapped = ledger.idempotency[key]
  if (!mapped?.startsWith(`${prefix}:`)) return undefined
  const id = mapped.slice(prefix.length + 1)
  return collection.find((item) => item.id === id)
}

export function setCurrentActor(ledger: PhotoClaimLedger, actorId: string): ClaimActor {
  const actor = actorById(actorId)
  ledger.currentActorId = actor.id
  return actor
}

export function submitPhoto(
  ledger: PhotoClaimLedger,
  input: SubmitPhotoInput,
  now: string = nowText(),
): ClaimMutationResult {
  const missing = [
    !input.fileName?.trim() && '文件名',
    !input.photographerName?.trim() && '拍摄者',
    !input.pointCode?.trim() && '点位编号',
    !input.pointName?.trim() && '点位名称',
    !input.capturedAt?.trim() && '采集时刻',
  ].filter(Boolean) as string[]
  if (missing.length) return fail(`照片提交缺少：${missing.join('、')}`)

  const existingPhoto = idempotent(ledger, input.idempotencyKey, 'photo', ledger.photos)
  if (existingPhoto) {
    return { ok: true, message: '同一幂等提交已存在，未重复建立照片来源', photo: existingPhoto }
  }

  const capturedAt = normalizeMoment(input.capturedAt)
  const uploadedAt = input.uploadedAt ? normalizeMoment(input.uploadedAt) : now
  const id = nextId(ledger, 'PHOTO')
  const credential =
    input.captureCredential?.trim() || `CAP-${id.slice(-6)}-${uploadedAt.replace(/[^0-9]/g, '').slice(0, 14)}`
  const receiptStatus = input.uploadReceiptStatus ?? '已返回'

  const photo: PhotoSubmission = {
    id,
    submissionNo: `TP-${id.slice(-6)}`,
    fileName: input.fileName.trim(),
    captureCredential: credential,
    photographerId: input.photographerId || `actor-${input.photographerName.trim()}`,
    photographerName: input.photographerName.trim(),
    pointCode: input.pointCode.trim(),
    pointName: input.pointName.trim(),
    capturedAt,
    capturedInstant: momentInstant(capturedAt),
    uploadedAt,
    uploadedInstant: momentInstant(uploadedAt),
    uploadChannel: input.uploadChannel ?? '手机',
    fileSize: input.fileSize?.trim() || undefined,
    note: input.note?.trim() || undefined,
    supplementTo: input.supplementTo?.trim() || undefined,
    receiverId: input.receiverId,
    receiverName: input.receiverName?.trim() || undefined,
    idempotencyKey: input.idempotencyKey,
    status: '待认领',
    confirmations: [],
  }
  ledger.photos.push(photo)
  if (input.idempotencyKey) ledger.idempotency[input.idempotencyKey] = `photo:${id}`

  const receiptId = nextId(ledger, 'RCPT')
  const receipt: PhotoReceipt = {
    id: receiptId,
    receiptNo: `UPR-${receiptId.slice(-6)}`,
    kind: '上传回执',
    status: receiptStatus === '待返回' ? '待返回' : '已返回',
    photoId: id,
    fileName: photo.fileName,
    captureCredential: credential,
    createdAt: uploadedAt,
    returnedAt: receiptStatus === '待返回' ? undefined : uploadedAt,
    responsibilityId: input.receiverId,
    responsibilityName: input.receiverName?.trim() || '待指定交接接收人',
    message: receiptStatus === '待返回' ? '上传端已接收，回执尚未返回' : '上传回执已返回',
  }
  ledger.receipts.push(receipt)

  return {
    ok: true,
    message: `同名文件按拍摄者、点位和采集时刻分别建账：${photo.fileName} / ${photo.pointName} / ${photo.capturedAt}`,
    photo,
    receipt,
  }
}

export function placeUploadReceipt(
  ledger: PhotoClaimLedger,
  input: PlaceUploadReceiptInput,
  now: string = nowText(),
): ClaimMutationResult {
  const photo = findPhoto(ledger, input.photoId)
  if (!photo) return fail('没有找到要放入巡检记录的照片')
  if (!input.inspectionId) return fail('缺少待签巡检记录编号')

  const existing = idempotent(ledger, input.idempotencyKey, 'receipt', ledger.receipts)
  if (existing) return { ok: true, message: '上传回执已在待签记录中', receipt: existing }

  const status = input.status ?? '待返回'
  const id = nextId(ledger, 'RCPT')
  const receipt: PhotoReceipt = {
    id,
    receiptNo: `UPR-INSP-${id.slice(-6)}`,
    kind: '上传回执',
    status: status === '已返回' ? '已返回' : '待返回',
    photoId: photo.id,
    fileName: photo.fileName,
    captureCredential: photo.captureCredential,
    inspectionId: input.inspectionId,
    inspectionCode: input.inspectionCode || `INSP-${input.inspectionId}`,
    createdAt: now,
    returnedAt: status === '已返回' ? now : undefined,
    placedBy: input.actor,
    responsibilityId: input.responsibilityId ?? input.actor.id,
    responsibilityName: input.responsibilityName ?? input.actor.name,
    message: '接班人已将照片上传回执放入待签巡检记录',
  }
  ledger.receipts.push(receipt)
  if (input.idempotencyKey) ledger.idempotency[input.idempotencyKey] = `receipt:${id}`
  return { ok: true, message: `上传回执 ${receipt.receiptNo} 已放入 ${receipt.inspectionCode}`, receipt }
}

export function returnUploadReceipt(
  ledger: PhotoClaimLedger,
  receiptId: string,
  now: string = nowText(),
): ClaimMutationResult {
  const receipt = ledger.receipts.find((item) => item.id === receiptId)
  if (!receipt) return fail('没有找到上传回执')
  if (receipt.status === '已返回') return { ok: true, message: '上传回执已经返回', receipt }
  receipt.status = '已返回'
  receipt.returnedAt = now
  receipt.message = '上传回执已返回并可用于巡检签收核对'
  return { ok: true, message: `上传回执 ${receipt.receiptNo} 已返回`, receipt }
}

export function requestPhotoClaim(
  ledger: PhotoClaimLedger,
  input: RequestClaimInput,
  now: string = nowText(),
): ClaimMutationResult {
  const photo = input.photoId ? findPhoto(ledger, input.photoId) : ledger.photos.find(
    (item) => item.captureCredential === input.captureCredential?.trim(),
  )
  if (!photo) return fail('没有找到拍摄凭据对应的照片提交')
  if (!input.actor.canClaim) {
    return fail('当前人员没有照片领用权限，只能查看本人尚待交接的材料', 'PERMISSION_DENIED')
  }

  const existingClaim = idempotent(ledger, input.idempotencyKey, 'claim', ledger.claims)
  if (existingClaim) {
    return {
      ok: existingClaim.status !== '已驳回',
      code: existingClaim.status === '已驳回' ? 'DUPLICATE_SCOPE' : undefined,
      message: `重复领用请求按幂等凭据返回：${existingClaim.claimNo}`,
      claim: existingClaim,
    }
  }

  const pointCode = input.pointCode?.trim() || photo.pointCode
  const pointName = input.pointName?.trim() || photo.pointName
  const pointChanged = input.pointChanged ?? pointKey(pointCode) !== pointKey(photo.pointCode)
  const scopeKey = scopeKeyFor(photo.captureCredential, pointCode)
  const existingConfirmed = findConfirmedScope(ledger, scopeKey)

  const id = nextId(ledger, 'CLAIM')
  const claim: PhotoClaim = {
    id,
    claimNo: `LY-${id.slice(-6)}`,
    idempotencyKey: input.idempotencyKey,
    photoId: photo.id,
    captureCredential: photo.captureCredential,
    fileName: photo.fileName,
    photographerId: photo.photographerId,
    photographerName: photo.photographerName,
    pointCode,
    pointName,
    capturedAt: photo.capturedAt,
    channel: input.channel,
    actor: input.actor,
    inspectionId: input.inspectionId,
    inspectionCode: input.inspectionCode,
    status: input.channel === '手机' ? '手机已放行' : '巡检待回执',
    scopeKey,
    pointChanged,
    requestedAt: now,
    releasedAt: input.channel === '手机' ? now : undefined,
  }

  if (existingConfirmed) {
    claim.status = '已驳回'
    claim.resolvedAt = now
    claim.reason = `同一点位已有有效确认 ${existingConfirmed.receiptNo ?? existingConfirmed.claimNo}`
  }

  ledger.claims.push(claim)
  if (input.idempotencyKey) ledger.idempotency[input.idempotencyKey] = `claim:${id}`

  if (claim.status !== '已驳回') {
    photo.activeClaimId = claim.id
    photo.status = claim.channel === '手机' ? '领用放行' : '确认中'
  }

  if (claim.status === '已驳回') {
    return {
      ok: false,
      code: 'DUPLICATE_SCOPE',
      message: claim.reason ?? '同一拍摄凭据在同一点位只能有一份有效确认',
      claim,
    }
  }

  return {
    ok: true,
    message:
      claim.channel === '手机'
        ? `手机端已放行领用凭据 ${claim.claimNo}，等待巡检确认回执`
        : `巡检确认页已建立领用凭据 ${claim.claimNo}，请生成归属回执`,
    claim,
  }
}

export function confirmPhotoClaim(
  ledger: PhotoClaimLedger,
  claimId: string,
  actor?: ClaimActor,
  now: string = nowText(),
): ClaimMutationResult {
  const claim = findClaim(ledger, claimId)
  if (!claim) return fail('没有找到领用凭据')
  if (claim.status === '已确认') {
    const receipt = ledger.receipts.find((item) => item.claimId === claim.id && item.status === '已回执')
    return { ok: true, message: `领用凭据 ${claim.claimNo} 已确认，回执 ${claim.receiptNo}`, claim, receipt }
  }
  if (claim.status === '已驳回' || claim.status === '领用未发生') {
    return fail(`领用凭据 ${claim.claimNo} 已结束（${claim.status}），不能继续确认`, 'CLAIM_CLOSED')
  }

  const confirmer = actor ?? claim.actor
  if (!confirmer.canClaim) return fail('当前人员没有照片归属确认权限', 'PERMISSION_DENIED')

  const duplicate = findConfirmedScope(ledger, claim.scopeKey, claim.id)
  if (duplicate) {
    claim.status = '已驳回'
    claim.resolvedAt = now
    claim.reason = `同一点位已有有效确认 ${duplicate.receiptNo ?? duplicate.claimNo}`
    return {
      ok: false,
      code: 'DUPLICATE_SCOPE',
      message: claim.reason,
      claim,
    }
  }

  ledger.sequence += 1
  const receiptNo = `QRS-${String(ledger.sequence).padStart(6, '0')}`
  claim.status = '已确认'
  claim.confirmedAt = now
  claim.receiptNo = receiptNo
  claim.actor = confirmer

  const receipt: PhotoReceipt = {
    id: `RCPT-${String(ledger.sequence).padStart(6, '0')}`,
    receiptNo,
    kind: '巡检领用回执',
    status: '已回执',
    photoId: claim.photoId,
    fileName: claim.fileName,
    captureCredential: claim.captureCredential,
    inspectionId: claim.inspectionId,
    inspectionCode: claim.inspectionCode,
    claimId: claim.id,
    createdAt: now,
    returnedAt: now,
    placedBy: confirmer,
    responsibilityId: confirmer.id,
    responsibilityName: confirmer.name,
    message: `拍摄凭据 ${claim.captureCredential} 在点位 ${claim.pointCode} 的唯一有效归属确认`,
  }
  ledger.receipts.push(receipt)

  const photo = findPhoto(ledger, claim.photoId)
  if (photo) {
    photo.status = '已确认归属'
    photo.activeClaimId = claim.id
    if (!photo.confirmations.some((item) => item.scopeKey === claim.scopeKey)) {
      photo.confirmations.push({
        scopeKey: claim.scopeKey,
        pointCode: claim.pointCode,
        pointName: claim.pointName,
        inspectionId: claim.inspectionId,
        inspectionCode: claim.inspectionCode,
        claimId: claim.id,
        receiptNo,
        confirmedAt: now,
      })
    }
  }

  return { ok: true, message: `照片归属已确认，巡检回执 ${receiptNo}`, claim, receipt }
}

export function confirmPhotoOwnership(
  ledger: PhotoClaimLedger,
  input: RequestClaimInput,
  now: string = nowText(),
): ClaimMutationResult {
  const requested = requestPhotoClaim(ledger, { ...input, channel: '巡检确认' }, now)
  if (!requested.ok || !requested.claim) return requested
  return confirmPhotoClaim(ledger, requested.claim.id, input.actor, now)
}

export function voidPhotoClaim(
  ledger: PhotoClaimLedger,
  claimId: string,
  actor: ClaimActor,
  reason?: string,
  now: string = nowText(),
): ClaimMutationResult {
  const claim = findClaim(ledger, claimId)
  if (!claim) return fail('没有找到领用凭据')
  if (!actor.canClaim) return fail('当前人员没有核查领用凭据的权限', 'PERMISSION_DENIED')
  if (claim.status === '已确认') {
    return fail('有效归属确认不能直接标记为未发生；如需更正请先撤回对应巡检签收', 'CONFIRMED_CLAIM')
  }
  if (claim.status === '领用未发生') return { ok: true, message: '该领用已查明未发生', claim }

  claim.status = '领用未发生'
  claim.resolvedAt = now
  claim.reason = reason?.trim() || '重开后核对：上传端虽放行，但未形成巡检有效回执，本次领用未发生'

  ledger.sequence += 1
  const receiptId = `RCPT-${String(ledger.sequence).padStart(6, '0')}`
  ledger.receipts.push({
    id: receiptId,
    receiptNo: `VOID-${String(ledger.sequence).padStart(6, '0')}`,
    kind: '巡检领用回执',
    status: '未发生',
    photoId: claim.photoId,
    fileName: claim.fileName,
    captureCredential: claim.captureCredential,
    inspectionId: claim.inspectionId,
    inspectionCode: claim.inspectionCode,
    claimId: claim.id,
    createdAt: now,
    returnedAt: now,
    placedBy: actor,
    responsibilityId: actor.id,
    responsibilityName: actor.name,
    message: claim.reason,
  })

  const photo = findPhoto(ledger, claim.photoId)
  if (photo) {
    const otherPending = ledger.claims
      .filter((item) => item.photoId === photo.id && isPendingClaim(item.status))
      .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))
    if (photo.confirmations.length > 0) {
      photo.status = '已确认归属'
      photo.activeClaimId = photo.confirmations[photo.confirmations.length - 1]?.claimId
    } else if (otherPending.length) {
      photo.activeClaimId = otherPending[0].id
      photo.status = otherPending[0].channel === '手机' ? '领用放行' : '确认中'
    } else {
      photo.activeClaimId = undefined
      photo.status = '待认领'
    }
  }

  return { ok: true, message: `已查明领用凭据 ${claim.claimNo} 没有发生有效领用`, claim }
}

function pointMatches(photoPoint: string, linkedPoint: string): boolean {
  const a = pointKey(photoPoint)
  const b = pointKey(linkedPoint)
  return Boolean(a && b && (a === b || a.includes(b) || b.includes(a)))
}

function extractPointCodes(text: string | undefined): string[] {
  if (!text) return []
  const matches = text.match(/[A-Za-z]{0,3}-?[A-Z]\d{2}(?:-[A-Z]\d{2})?/g) ?? []
  return [...new Set(matches.map((item) => pointKey(item)))]
}

export function evaluateInspectionCredential(
  ledger: PhotoClaimLedger,
  inspection: EntryRow,
): InspectionCredentialView {
  const inspectionId = Number(inspection.id)
  const inspectionCode = String(inspection['登记编号'] ?? `INSP-${inspectionId}`)
  const inspectionDate = String(inspection['巡检日期'] ?? '')
  const ownerName = String(inspection['负责人'] ?? '')
  const legacyPhoto = String(inspection['现场照片'] ?? '').trim()

  const claims = ledger.claims.filter((claim) => claim.inspectionId === inspectionId)
  const receipts = ledger.receipts.filter((receipt) => receipt.inspectionId === inspectionId)
  const confirmedClaims = claims.filter((claim) => claim.status === '已确认')
  const unresolvedClaims = claims.filter((claim) => isPendingClaim(claim.status))
  const pendingReceipts = receipts.filter((receipt) => receipt.status === '待返回' || receipt.status === '待回执')

  const linkedPhotoIds = [...new Set([...claims.map((c) => c.photoId), ...receipts.map((r) => r.photoId)])]
  const linkedPhotos = linkedPhotoIds
    .map((id) => findPhoto(ledger, id))
    .filter((photo): photo is PhotoSubmission => Boolean(photo))

  const duplicateScopes = [...new Set(confirmedClaims.map((claim) => claim.scopeKey))]
    .map((scopeKey) => ({ scopeKey, claims: confirmedClaims.filter((claim) => claim.scopeKey === scopeKey) }))
    .filter((group) => group.claims.length > 1)

  const blockers: string[] = []
  for (const claim of unresolvedClaims) {
    if (claim.status === '手机已放行') {
      blockers.push(`拍摄凭据 ${claim.captureCredential}（${claim.fileName}）已从手机端放行，领用凭据 ${claim.claimNo} 尚无巡检回执`)
    } else {
      blockers.push(`巡检确认领用凭据 ${claim.claimNo}（${claim.fileName}）尚未生成归属回执`)
    }
  }
  for (const receipt of pendingReceipts) {
    blockers.push(`照片 ${receipt.fileName} 的上传回执 ${receipt.receiptNo} 尚未返回`)
  }
  for (const group of duplicateScopes) {
    blockers.push(`点位 ${group.claims[0].pointCode} 的拍摄凭据 ${group.claims[0].captureCredential} 存在 ${group.claims.length} 份有效确认`)
  }

  const hasPhotoEvidence = claims.length > 0 || receipts.length > 0 || Boolean(legacyPhoto)
  if (hasPhotoEvidence && confirmedClaims.length === 0 && unresolvedClaims.length === 0 && pendingReceipts.length === 0) {
    blockers.push(legacyPhoto ? `巡检照片 ${legacyPhoto} 尚未建立现场照片领用凭据` : '巡检关联照片缺少有效归属确认')
  }

  const linkedPointCodes = [
    ...claims.map((claim) => claim.pointCode),
    ...receipts.map((receipt) => {
      const photo = findPhoto(ledger, receipt.photoId)
      return photo?.pointCode ?? ''
    }),
    ...extractPointCodes(legacyPhoto),
  ].filter(Boolean)

  const eventTimes = [
    ...claims.map((claim) => momentInstant(claim.requestedAt)),
    ...receipts.map((receipt) => momentInstant(receipt.createdAt)),
  ].filter((time) => time > 0)
  const referenceInstant = eventTimes.length ? Math.min(...eventTimes) : momentInstant(`${inspectionDate} 23:59:59`)

  const laterPhotos: LaterPhotoView[] = ledger.photos
    .filter((photo) => linkedPointCodes.some((point) => pointMatches(photo.pointCode, point)))
    .filter((photo) => photo.uploadedInstant > referenceInstant || photo.capturedInstant > referenceInstant)
    .map((photo) => {
      const latestReceipt = [...ledger.receipts]
        .filter((receipt) => receipt.photoId === photo.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
      const timeReason = photo.uploadedInstant > referenceInstant ? '上传时间晚于凭据放入/领用时间' : '采集时间晚于巡检凭据基准时间'
      return {
        photo,
        reason: timeReason,
        responsibilityName: latestReceipt?.responsibilityName ?? photo.receiverName ?? ownerName ?? '待指定后到影像接收人',
        alreadyLinked: linkedPhotoIds.includes(photo.id),
      }
    })
    .sort((a, b) => b.photo.uploadedInstant - a.photo.uploadedInstant)

  return {
    inspectionId,
    inspectionCode,
    inspectionDate,
    ownerName,
    row: inspection,
    claims,
    receipts,
    confirmedClaims,
    unresolvedClaims,
    pendingReceipts,
    linkedPhotoIds,
    linkedPhotos,
    laterPhotos,
    duplicateScopes,
    blockers,
    canSign: blockers.length === 0,
    hasPhotoEvidence,
    signoff: ledger.signoffs.find((item) => item.inspectionId === inspectionId),
  }
}

export function recordInspectionSignoff(
  ledger: PhotoClaimLedger,
  inspection: EntryRow,
  actor: ClaimActor,
  now: string = nowText(),
): ClaimMutationResult {
  if (!actor.canClaim) {
    return fail('当前人员没有照片领用与巡检签收权限', 'PERMISSION_DENIED')
  }
  const view = evaluateInspectionCredential(ledger, inspection)
  if (view.signoff) {
    return {
      ok: true,
      message: `巡检 ${view.inspectionCode} 已签收，未重复生成签收记录`,
      signoff: view.signoff,
    }
  }
  if (!view.canSign) {
    return {
      ok: false,
      code: 'PHOTO_CREDENTIAL_BLOCKED',
      message: `巡检 ${view.inspectionCode} 尚不能签收：${view.blockers[0]}`,
      blockers: view.blockers,
    }
  }

  ledger.sequence += 1
  const signoff: InspectionSignoff = {
    inspectionId: view.inspectionId,
    inspectionCode: view.inspectionCode,
    actor,
    signedAt: now,
    claimIds: view.confirmedClaims.map((claim) => claim.id),
    photoIds: [...new Set(view.confirmedClaims.map((claim) => claim.photoId))],
    receiptNos: view.confirmedClaims.map((claim) => claim.receiptNo).filter((no): no is string => Boolean(no)),
    scopeKeys: [...new Set(view.confirmedClaims.map((claim) => claim.scopeKey))],
  }
  ledger.signoffs.push(signoff)
  return {
    ok: true,
    message: `巡检 ${view.inspectionCode} 签收完成，引用 ${signoff.photoIds.length} 张照片、${signoff.receiptNos.length} 份有效回执，无重复引用`,
    signoff,
  }
}
