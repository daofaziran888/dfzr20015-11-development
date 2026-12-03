/**
 * 现场照片领用凭据、同名照片分源、同凭据并发领用和巡检签收规则测试。
 */
import { beforeEach, describe, expect, it } from 'vitest'

import { listRows, resetRows } from '@/data/local-store'
import { MemoryLedgerStorage } from '@/data/photo-claim-store'
import { PhotoClaimService } from '@/api/photo-claim-service'
import { createInterleavingScenario } from '@/domain/photo-claim-scenario'
import {
  actorById,
  confirmPhotoClaim,
  confirmPhotoOwnership,
  createEmptyLedger,
  evaluateInspectionCredential,
  recordInspectionSignoff,
  requestPhotoClaim,
  returnUploadReceipt,
  sameNameGroups,
  submitPhoto,
  visiblePhotos,
  voidPhotoClaim,
  type PhotoClaimLedger,
} from '@/domain/photo-claim'
import type { EntryRow } from '@/data/types'

const zhang = actorById('inspector-zhang')
const li = actorById('inspector-li')
const zhao = actorById('viewer-zhao')

const inspectionRow = {
  id: 6,
  status: '待确认',
  pending: true,
  abnormal: false,
  巡检日期: '2026-12-03',
  作物阶段: '灌浆期',
  长势评分: '良',
  现场照片: '田间现场照片.jpg',
  登记编号: 'INSP-20261203-A01',
  负责人: '李四',
  生效版本: 'v1.0',
  备注说明: '交错演练',
} as EntryRow

function reopen(ledger: PhotoClaimLedger): PhotoClaimLedger {
  return JSON.parse(JSON.stringify(ledger)) as PhotoClaimLedger
}

describe('同名照片与拍摄身份', () => {
  it('同一文件名的两笔提交按拍摄者、点位、采集时刻和凭据分开', () => {
    const ledger = createEmptyLedger()
    const first = submitPhoto(
      ledger,
      {
        fileName: '田间现场照片.jpg',
        photographerId: zhang.id,
        photographerName: zhang.name,
        pointCode: 'A01',
        pointName: 'A01地块东南角',
        capturedAt: '2026-12-03 08:10:24',
        captureCredential: 'CAP-A-0810',
      },
      '2026-12-03 08:12:00',
    )
    const second = submitPhoto(
      ledger,
      {
        fileName: '田间现场照片.jpg',
        photographerId: zhang.id,
        photographerName: zhang.name,
        pointCode: 'A01',
        pointName: 'A01地块中心',
        capturedAt: '2026-12-03 09:42:10',
        captureCredential: 'CAP-A-0942',
      },
      '2026-12-03 10:05:00',
    )

    expect(first.ok).toBe(true)
    expect(second.ok).toBe(true)
    expect(first.photo?.id).not.toBe(second.photo?.id)
    expect(first.photo?.captureCredential).not.toBe(second.photo?.captureCredential)
    expect(ledger.photos).toHaveLength(2)
    expect(sameNameGroups(ledger).get('田间现场照片.jpg')).toHaveLength(2)
    expect(ledger.photos[0].pointName).toBe('A01地块东南角')
    expect(ledger.photos[1].pointName).toBe('A01地块中心')
    expect(ledger.photos[1].status).toBe('待认领')
  })

  it('无领用权限人员只能看到本人尚待交接的材料，且不能发起领用', () => {
    const ledger = createEmptyLedger()
    const other = submitPhoto(ledger, {
      fileName: '他人照片.jpg',
      photographerId: zhang.id,
      photographerName: zhang.name,
      pointCode: 'A01',
      pointName: 'A01',
      capturedAt: '2026-12-03 08:00:00',
    })
    const own = submitPhoto(ledger, {
      fileName: '我的待交接.jpg',
      photographerId: zhao.id,
      photographerName: zhao.name,
      pointCode: 'C01',
      pointName: 'C01试验田',
      capturedAt: '2026-12-03 09:00:00',
    })

    expect(visiblePhotos(ledger, zhao).map((photo) => photo.id)).toEqual([own.photo?.id])

    const claim = requestPhotoClaim(ledger, {
      photoId: own.photo!.id,
      channel: '手机',
      actor: zhao,
    })
    expect(claim.ok).toBe(false)
    expect(claim.code).toBe('PERMISSION_DENIED')

    const signoff = recordInspectionSignoff(ledger, inspectionRow, zhao)
    expect(signoff.ok).toBe(false)
    expect(signoff.code).toBe('PERMISSION_DENIED')

    void other
  })
})

describe('同一拍摄凭据的两次领用与巡检签收', () => {
  beforeEach(() => {
    resetRows('inspection')
  })

  it('交错后重开：手机领用可被查明未发生，巡检确认成为唯一有效引用且签收不重复', () => {
    const scenario = createInterleavingScenario()
    const firstPhoto = scenario.photos[0]
    const secondPhoto = scenario.photos[1]
    const phoneClaim = scenario.claims.find((claim) => claim.channel === '手机')!
    const inspectionClaim = scenario.claims.find((claim) => claim.channel === '巡检确认')!
    const pendingUpload = scenario.receipts.find(
      (receipt) => receipt.kind === '上传回执' && receipt.inspectionId === 6 && receipt.status === '待返回',
    )!

    expect(scenario.claims).toHaveLength(2)
    expect(phoneClaim.photoId).toBe(firstPhoto.id)
    expect(inspectionClaim.photoId).toBe(firstPhoto.id)
    expect(phoneClaim.captureCredential).toBe(firstPhoto.captureCredential)
    expect(inspectionClaim.captureCredential).toBe(firstPhoto.captureCredential)

    const initialView = evaluateInspectionCredential(scenario, inspectionRow)
    expect(initialView.canSign).toBe(false)
    expect(initialView.blockers.length).toBeGreaterThan(0)
    expect(initialView.laterPhotos.some((item) => item.photo.id === secondPhoto.id)).toBe(true)

    // 模拟关闭本机页面后重新打开：只保留持久化台账。
    const reopened = reopen(scenario)

    const receiptResult = returnUploadReceipt(reopened, pendingUpload.id, '2026-12-03 10:30:00')
    expect(receiptResult.ok).toBe(true)

    const voidResult = voidPhotoClaim(
      reopened,
      phoneClaim.id,
      li,
      '重开核对：手机端虽放行，但没有巡检回执，且巡检确认已形成有效凭据',
      '2026-12-03 10:31:00',
    )
    expect(voidResult.ok).toBe(true)
    expect(reopened.claims.find((claim) => claim.id === phoneClaim.id)?.status).toBe('领用未发生')

    const confirmResult = confirmPhotoClaim(reopened, inspectionClaim.id, li, '2026-12-03 10:32:00')
    expect(confirmResult.ok).toBe(true)
    expect(confirmResult.receipt?.receiptNo).toMatch(/^QRS-/)

    const view = evaluateInspectionCredential(reopened, inspectionRow)
    expect(view.canSign).toBe(true)
    expect(view.confirmedClaims).toHaveLength(1)
    expect(view.duplicateScopes).toHaveLength(0)

    const signoff = recordInspectionSignoff(reopened, inspectionRow, li, '2026-12-03 10:33:00')
    expect(signoff.ok).toBe(true)
    expect(signoff.signoff?.photoIds).toEqual([firstPhoto.id])
    expect(signoff.signoff?.claimIds).toEqual([inspectionClaim.id])
    expect(reopened.claims.filter((claim) => claim.status === '已确认')).toHaveLength(1)

    // 同名补报图仍是待认领材料，不进入本次签收引用。
    expect(reopened.photos.find((photo) => photo.id === secondPhoto.id)?.status).toBe('待认领')
    const later = view.laterPhotos.find((item) => item.photo.id === secondPhoto.id)
    expect(later?.responsibilityName).toBe('李四')
  })

  it('若手机领用先确认，巡检页重复领用会被驳回，最终仍只有一份有效确认', () => {
    const reopened = reopen(createInterleavingScenario())
    const phoneClaim = reopened.claims.find((claim) => claim.channel === '手机')!
    const inspectionClaim = reopened.claims.find((claim) => claim.channel === '巡检确认')!
    const pendingUpload = reopened.receipts.find((receipt) => receipt.status === '待返回')!

    expect(returnUploadReceipt(reopened, pendingUpload.id).ok).toBe(true)
    expect(confirmPhotoClaim(reopened, phoneClaim.id, zhang).ok).toBe(true)

    const duplicate = confirmPhotoClaim(reopened, inspectionClaim.id, li)
    expect(duplicate.ok).toBe(false)
    expect(duplicate.code).toBe('DUPLICATE_SCOPE')
    expect(reopened.claims.find((claim) => claim.id === inspectionClaim.id)?.status).toBe('已驳回')

    const view = evaluateInspectionCredential(reopened, inspectionRow)
    expect(view.canSign).toBe(true)
    expect(view.confirmedClaims).toHaveLength(1)
    expect(view.confirmedClaims[0].id).toBe(phoneClaim.id)
  })

  it('同一照片换到另一个巡检点时可以重新确认，但同一点位不能重复引用', () => {
    const ledger = createEmptyLedger()
    const photo = submitPhoto(ledger, {
      fileName: '跨点照片.jpg',
      photographerId: zhang.id,
      photographerName: zhang.name,
      pointCode: 'A01',
      pointName: 'A01',
      capturedAt: '2026-12-03 08:00:00',
      captureCredential: 'CAP-CROSS-POINT',
    }).photo!

    const firstPoint = confirmPhotoOwnership(ledger, {
      photoId: photo.id,
      channel: '巡检确认',
      actor: li,
      pointCode: 'A01',
      pointName: 'A01东南角',
      inspectionId: 1,
      inspectionCode: 'INSP-A01',
    })
    expect(firstPoint.ok).toBe(true)

    const secondPoint = confirmPhotoOwnership(ledger, {
      photoId: photo.id,
      channel: '巡检确认',
      actor: li,
      pointCode: 'A02',
      pointName: 'A02洼地',
      pointChanged: true,
      inspectionId: 2,
      inspectionCode: 'INSP-A02',
    })
    expect(secondPoint.ok).toBe(true)
    expect(photo.confirmations).toHaveLength(2)

    const samePointDuplicate = confirmPhotoOwnership(ledger, {
      photoId: photo.id,
      channel: '巡检确认',
      actor: li,
      pointCode: 'A01',
      pointName: 'A01东南角',
      inspectionId: 3,
      inspectionCode: 'INSP-DUP',
    })
    expect(samePointDuplicate.ok).toBe(false)
    expect(samePointDuplicate.code).toBe('DUPLICATE_SCOPE')
  })
})

describe('PhotoClaimService 持久化与签收落库', () => {
  beforeEach(() => {
    resetRows('inspection')
  })

  it('关闭后用同一存储重新打开，处理交错凭据并把巡检状态落为已确认', () => {
    const storage = new MemoryLedgerStorage()
    const firstService = new PhotoClaimService(storage)
    const scenario = firstService.loadScenario()
    const inspectionId = Number(scenario.claims[0].inspectionId)

    // 模拟页面关闭后重新打开：新建服务实例，但共享持久化存储。
    const reopenedService = new PhotoClaimService(storage)
    const ledger = reopenedService.getLedger()
    const pendingUpload = ledger.receipts.find((receipt) => receipt.status === '待返回')!
    const phoneClaim = ledger.claims.find((claim) => claim.channel === '手机')!
    const inspectionClaim = ledger.claims.find((claim) => claim.channel === '巡检确认')!

    expect(reopenedService.returnUploadReceipt(pendingUpload.id).ok).toBe(true)
    expect(reopenedService.voidClaim(phoneClaim.id, li).ok).toBe(true)
    expect(reopenedService.confirmClaim(inspectionClaim.id, li).ok).toBe(true)

    const signResult = reopenedService.signInspection(inspectionId, li.id)
    expect(signResult.ok).toBe(true)
    expect(signResult.message).toContain('签收完成')

    const inspection = listRows('inspection').find((row) => Number(row.id) === inspectionId)
    expect(inspection?.status).toBe('已确认')

    const finalService = new PhotoClaimService(storage)
    const finalLedger = finalService.getLedger()
    expect(finalLedger.signoffs).toHaveLength(1)
    expect(finalLedger.claims.filter((claim) => claim.status === '已确认')).toHaveLength(1)
    expect(finalLedger.photos[1].status).toBe('待认领')
  })
})
