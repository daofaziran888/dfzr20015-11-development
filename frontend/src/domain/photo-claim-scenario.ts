import {
  CLAIM_ACTORS,
  createEmptyLedger,
  placeUploadReceipt,
  requestPhotoClaim,
  submitPhoto,
  type PhotoClaimLedger,
} from './photo-claim'

export const DEMO_INSPECTION_CODE = 'INSP-20261203-A01'
export const DEMO_INSPECTION_ID = 6

/**
 * 构造题述交错场景：
 * 1. 同一文件名有两笔独立提交，拍摄者相同但点位、采集时刻和拍摄凭据不同；
 * 2. 第一笔照片的上传回执被接班人放入待签巡检，回执尚未返回；
 * 3. 同一个拍摄凭据分别在手机端和巡检确认页产生两次领用尝试；
 * 4. 两次领用都还没有形成最终签收，便于重开后继续确认或查明未发生。
 */
export function createInterleavingScenario(
  inspectionId: number = DEMO_INSPECTION_ID,
  inspectionCode: string = DEMO_INSPECTION_CODE,
): PhotoClaimLedger {
  const ledger = createEmptyLedger('inspector-li')
  const zhang = CLAIM_ACTORS.find((actor) => actor.id === 'inspector-zhang')!
  const li = CLAIM_ACTORS.find((actor) => actor.id === 'inspector-li')!

  const first = submitPhoto(
    ledger,
    {
      fileName: '田间现场照片.jpg',
      photographerId: zhang.id,
      photographerName: zhang.name,
      pointCode: 'A01',
      pointName: 'A01地块东南角',
      capturedAt: '2026-12-03 08:10:24',
      captureCredential: 'CAP-DEMO-A01-0810-ZS',
      uploadedAt: '2026-12-03 08:12:05',
      uploadChannel: '手机',
      fileSize: '4.2MB',
      note: '原采集者张三在东南角拍摄；接班人李四负责待签巡检交接',
      receiverId: li.id,
      receiverName: li.name,
      uploadReceiptStatus: '已返回',
      idempotencyKey: 'demo:photo:first',
    },
    '2026-12-03 08:12:05',
  ).photo!

  submitPhoto(
    ledger,
    {
      fileName: '田间现场照片.jpg',
      photographerId: zhang.id,
      photographerName: zhang.name,
      pointCode: 'A01',
      pointName: 'A01地块中心',
      capturedAt: '2026-12-03 09:42:10',
      captureCredential: 'CAP-DEMO-A01-0942-ZS',
      uploadedAt: '2026-12-03 10:05:31',
      uploadChannel: '手机',
      fileSize: '5.6MB',
      note: '原采集者补报的同名图；与第一张不是同一次拍摄，需继续认领补证',
      supplementTo: first.id,
      receiverId: li.id,
      receiverName: li.name,
      uploadReceiptStatus: '已返回',
      idempotencyKey: 'demo:photo:second',
    },
    '2026-12-03 10:05:31',
  )

  placeUploadReceipt(
    ledger,
    {
      photoId: first.id,
      inspectionId,
      inspectionCode,
      actor: li,
      responsibilityId: li.id,
      responsibilityName: li.name,
      status: '待返回',
      idempotencyKey: 'demo:upload-receipt:first',
    },
    '2026-12-03 09:05:00',
  )

  requestPhotoClaim(
    ledger,
    {
      photoId: first.id,
      channel: '手机',
      actor: zhang,
      inspectionId,
      inspectionCode,
      pointCode: 'A01',
      pointName: 'A01地块东南角',
      idempotencyKey: 'demo:claim:phone-same-credential',
    },
    '2026-12-03 10:20:00',
  )

  requestPhotoClaim(
    ledger,
    {
      photoId: first.id,
      channel: '巡检确认',
      actor: li,
      inspectionId,
      inspectionCode,
      pointCode: 'A01',
      pointName: 'A01地块东南角',
      idempotencyKey: 'demo:claim:inspection-same-credential',
    },
    '2026-12-03 10:21:00',
  )

  return ledger
}
