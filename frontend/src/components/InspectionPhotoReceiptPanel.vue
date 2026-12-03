<template>
  <section class="inspection-credential-panel" data-testid="inspection-photo-panel">
    <div class="inspection-panel-head">
      <div>
        <h3>田间巡检签收 · 现场照片领用凭据</h3>
        <p>
          签收前核对关联影像、同一拍摄凭据的领用回执，以及后到同名影像的接收责任人。
          待认领影像不会被计作已完成带图巡检。
        </p>
      </div>
      <ClaimActorSwitch v-model="actorId" />
    </div>

    <div class="inspection-toolbar">
      <label class="check-line">
        <input v-model="showResolved" type="checkbox" data-testid="show-resolved-inspections" />
        显示已确认 / 已签收巡检
      </label>
      <button class="btn" type="button" data-testid="refresh-inspection-credentials" @click="refresh">
        刷新凭据
      </button>
      <button class="btn ghost" type="button" data-testid="goto-photo-album" @click="goAlbum()">
        打开影像相册
      </button>
    </div>

    <p v-if="message" class="credential-message success" data-testid="inspection-sign-message">{{ message }}</p>
    <p v-if="errorMessage" class="credential-message error" data-testid="inspection-sign-error">{{ errorMessage }}</p>

    <div v-if="!actor.canClaim" class="permission-notice" data-testid="inspection-permission-notice">
      {{ actor.name }} 当前没有照片领用权限；这里只显示与本人拍摄、交接或待办相关的材料，不能确认或签收。
    </div>

    <div class="inspection-card-list">
      <article
        v-for="view in displayedViews"
        :key="view.inspectionId"
        class="inspection-card"
        :data-testid="`inspection-credential-${view.inspectionId}`"
        :data-status="String(view.row.status)"
        :data-can-sign="String(view.canSign)"
      >
        <header class="inspection-card-head">
          <div>
            <strong data-testid="inspection-code">{{ view.inspectionCode }}</strong>
            <span class="meta-line">{{ view.inspectionDate }} · {{ view.ownerName }} 负责</span>
          </div>
          <div class="head-badges">
            <span class="badge" :class="rowStatusClass(String(view.row.status))">{{ view.row.status }}</span>
            <span v-if="view.signoff" class="badge ok" data-testid="already-signed-badge">
              已签收 {{ view.signoff.signedAt }}
            </span>
          </div>
        </header>

        <div class="credential-summary">
          <div><span>有效照片引用</span><strong data-testid="confirmed-ref-count">{{ view.confirmedClaims.length }}</strong></div>
          <div><span>未闭合凭据</span><strong :class="{ 'danger-number': view.blockers.length > 0 }" data-testid="blocker-count">{{ view.blockers.length }}</strong></div>
          <div><span>同点位后到影像</span><strong data-testid="later-photo-count">{{ view.laterPhotos.length }}</strong></div>
        </div>

        <div v-if="view.confirmedClaims.length" class="credential-block">
          <h4>关联影像与有效领用回执</h4>
          <ul class="reference-list">
            <li v-for="claim in view.confirmedClaims" :key="claim.id" :data-testid="`confirmed-reference-${claim.id}`">
              <button class="link photo-link" type="button" :data-testid="`locate-confirmed-${claim.id}`" @click="locatePhoto(claim.photoId)">
                {{ claim.fileName }}
              </button>
              <span class="ref-meta">
                {{ claim.photographerName }} · {{ claim.pointCode }} {{ claim.pointName }} · {{ claim.capturedAt }}
              </span>
              <span class="ref-meta">
                {{ claim.channel }}领用 / {{ claim.actor.name }} · 凭据 {{ claim.claimNo }} ·
                回执 <strong>{{ claim.receiptNo }}</strong>
              </span>
            </li>
          </ul>
        </div>

        <div v-if="view.unresolvedClaims.length" class="credential-block pending-block">
          <h4>尚无回执的领用尝试</h4>
          <ul class="reference-list">
            <li v-for="claim in view.unresolvedClaims" :key="claim.id" :data-testid="`pending-claim-${claim.id}`">
              <button class="link photo-link" type="button" @click="locatePhoto(claim.photoId)">{{ claim.fileName }}</button>
              <span class="badge warn">{{ claim.status }}</span>
              <span class="ref-meta">{{ claim.channel }} · {{ claim.actor.name }} · {{ claim.claimNo }} · {{ claim.requestedAt }}</span>
              <div class="inline-actions">
                <button
                  v-if="actor.canClaim"
                  class="link"
                  type="button"
                  :data-testid="`inspection-continue-claim-${claim.id}`"
                  @click="continueClaim(claim)"
                >
                  继续确认
                </button>
                <button class="link" type="button" :data-testid="`inspection-locate-claim-${claim.id}`" @click="locatePhoto(claim.photoId)">
                  到相册核查
                </button>
              </div>
            </li>
          </ul>
        </div>

        <div v-if="view.pendingReceipts.length" class="credential-block pending-block">
          <h4>待返回的照片上传回执</h4>
          <ul class="reference-list">
            <li v-for="receipt in view.pendingReceipts" :key="receipt.id" :data-testid="`pending-receipt-${receipt.id}`">
              <button class="link photo-link" type="button" @click="locatePhoto(receipt.photoId)">{{ receipt.fileName }}</button>
              <span class="badge warn">{{ receipt.status }}</span>
              <span class="ref-meta">{{ receipt.receiptNo }} · 放入人 {{ receipt.placedBy?.name ?? receipt.responsibilityName }} · {{ receipt.createdAt }}</span>
              <button
                v-if="actor.canClaim"
                class="link"
                type="button"
                :data-testid="`return-receipt-${receipt.id}`"
                @click="returnReceipt(receipt.id)"
              >
                标记回执已返回
              </button>
            </li>
          </ul>
        </div>

        <div v-if="view.laterPhotos.length" class="credential-block later-block">
          <h4>后到影像与接收责任</h4>
          <div class="later-list">
            <article v-for="later in view.laterPhotos" :key="later.photo.id" class="later-item" :data-testid="`later-photo-${later.photo.id}`">
              <div class="later-title">
                <button class="link photo-link" type="button" :data-testid="`locate-later-${later.photo.id}`" @click="locatePhoto(later.photo.id)">
                  {{ later.photo.fileName }}
                </button>
                <span class="badge" :class="photoStatusClass(later.photo.status)">{{ later.photo.status }}</span>
                <span v-if="later.alreadyLinked" class="badge neutral">已关联</span>
              </div>
              <p>{{ later.photo.photographerName }} · {{ later.photo.pointCode }} {{ later.photo.pointName }} · 采集 {{ later.photo.capturedAt }}</p>
              <p class="responsibility-line" data-testid="later-responsibility">
                接收责任：<strong>{{ later.responsibilityName }}</strong>
                <span class="reason">（{{ later.reason }}）</span>
              </p>
              <p class="credential-small">拍摄凭据：{{ later.photo.captureCredential }}</p>
            </article>
          </div>
        </div>

        <div v-if="view.blockers.length" class="blocker-box" data-testid="sign-blockers">
          <strong>签收前必须闭合：</strong>
          <p v-for="(blocker, index) in view.blockers" :key="index" class="blocker-line">• {{ blocker }}</p>
        </div>
        <div v-else class="ready-box" data-testid="sign-ready">
          照片领用凭据完整：有效引用唯一，未发现重复签收引用。
        </div>

        <div class="inspection-actions">
          <button
            class="btn primary"
            type="button"
            :data-testid="`sign-inspection-${view.inspectionId}`"
            :disabled="busy || !actor.canClaim || Boolean(view.signoff)"
            @click="signInspection(view.inspectionId)"
          >
            {{ view.signoff ? '已完成签收' : '签收巡检并核对照片凭据' }}
          </button>
          <button
            class="btn"
            type="button"
            :data-testid="`locate-associated-${view.inspectionId}`"
            @click="locateFirst(view)"
          >
            定位关联影像
          </button>
          <button class="btn ghost" type="button" :data-testid="`toggle-credential-detail-${view.inspectionId}`" @click="toggleDetail(view.inspectionId)">
            {{ expandedId === view.inspectionId ? '收起完整凭据' : '查看完整凭据' }}
          </button>
        </div>

        <div v-if="expandedId === view.inspectionId" class="full-credential" data-testid="full-credential">
          <h4>完整凭据流水</h4>
          <ul class="timeline-list">
            <li v-for="claim in view.claims" :key="claim.id">
              <strong>{{ claim.claimNo }} · {{ claim.channel }} · {{ claim.status }}</strong>
              <span>{{ claim.fileName }} / {{ claim.captureCredential }} / {{ claim.pointCode }} · {{ claim.actor.name }} · {{ claim.requestedAt }}</span>
              <span v-if="claim.receiptNo">回执：{{ claim.receiptNo }}</span>
              <span v-if="claim.reason" class="claim-reason">{{ claim.reason }}</span>
            </li>
            <li v-for="receipt in view.receipts" :key="receipt.id">
              <strong>{{ receipt.receiptNo }} · {{ receipt.kind }} · {{ receipt.status }}</strong>
              <span>{{ receipt.fileName }} · {{ receipt.responsibilityName }} · {{ receipt.createdAt }}</span>
              <span v-if="receipt.message">{{ receipt.message }}</span>
            </li>
            <li v-if="!view.claims.length && !view.receipts.length" class="muted-text">暂无照片领用凭据记录。</li>
          </ul>
        </div>
      </article>

      <div v-if="!displayedViews.length" class="empty-state">没有待处理巡检记录；可勾选显示已确认记录。</div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import ClaimActorSwitch from '@/components/ClaimActorSwitch.vue'
import { listRows } from '@/data/local-store'
import { PHOTO_CLAIM_STORAGE_KEY } from '@/data/photo-claim-store'
import { photoClaimService } from '@/api/photo-claim-service'
import { actorById, type ClaimActor, type InspectionCredentialView, type PhotoClaim, type PhotoSubmission } from '@/domain/photo-claim'
import type { EntryRow } from '@/data/types'

const emit = defineEmits<{ signed: [] }>()
const router = useRouter()
const rows = ref<EntryRow[]>(listRows('inspection'))
const ledgerVersion = ref(0)
const actorId = ref(photoClaimService.getLedger().currentActorId)
const actor = computed(() => actorById(actorId.value))
const showResolved = ref(false)
const expandedId = ref<number | null>(null)
const busy = ref(false)
const message = ref('')
const errorMessage = ref('')

const views = computed<InspectionCredentialView[]>(() => {
  void ledgerVersion.value
  return rows.value
    .map((row) => photoClaimService.evaluateInspectionCredential(row))
    .sort((a, b) => Number(b.row.id) - Number(a.row.id))
})

function isActorRelated(view: InspectionCredentialView, person: ClaimActor): boolean {
  return (
    view.linkedPhotos.some((photo) => photo.photographerId === person.id) ||
    view.claims.some((claim) => claim.actor.id === person.id || claim.photographerId === person.id) ||
    view.receipts.some(
      (receipt) => receipt.placedBy?.id === person.id || receipt.responsibilityId === person.id,
    ) ||
    view.laterPhotos.some(
      (later) => later.photo.photographerId === person.id || later.responsibilityName === person.name,
    ) ||
    String(view.row['负责人'] ?? '') === person.name
  )
}

const permissionViews = computed(() =>
  views.value.filter((view) => actor.value.canClaim || isActorRelated(view, actor.value)),
)

const displayedViews = computed(() =>
  permissionViews.value.filter((view) => showResolved.value || String(view.row.status) !== '已确认'),
)

function refresh() {
  rows.value = listRows('inspection')
  ledgerVersion.value += 1
}

function rowStatusClass(status: string): string {
  if (status === '已确认') return 'ok'
  if (status === '待确认') return 'warn'
  if (status === '草稿') return 'neutral'
  return 'danger'
}

function photoStatusClass(status: PhotoSubmission['status']): string {
  if (status === '已确认归属') return 'ok'
  if (status === '待认领') return 'neutral'
  if (status === '领用未发生') return 'muted'
  return 'warn'
}

function toggleDetail(id: number) {
  expandedId.value = expandedId.value === id ? null : id
}

function locatePhoto(photoId: string) {
  void router.push({ path: '/photo_album', query: { photoId } })
}

function locateFirst(view: InspectionCredentialView) {
  const photoId = view.confirmedClaims[0]?.photoId ?? view.linkedPhotoIds[0] ?? view.laterPhotos[0]?.photo.id
  if (photoId) locatePhoto(photoId)
  else void router.push('/photo_album')
}

function goAlbum() {
  void router.push('/photo_album')
}

function returnReceipt(receiptId: string) {
  const result = photoClaimService.returnUploadReceipt(receiptId)
  if (result.ok) message.value = result.message
  else errorMessage.value = result.message
  refresh()
}

function continueClaim(claim: PhotoClaim) {
  const result = photoClaimService.confirmClaim(claim.id, actor.value)
  if (result.ok) message.value = result.message
  else errorMessage.value = result.message
  refresh()
}

async function signInspection(id: number) {
  busy.value = true
  errorMessage.value = ''
  message.value = ''
  try {
    const result = photoClaimService.signInspection(id, actorId.value)
    if (result.ok) {
      message.value = result.message
      emit('signed')
    } else {
      errorMessage.value = result.message || '巡检签收被照片凭据规则阻止'
    }
    refresh()
  } finally {
    busy.value = false
  }
}

function handleStorageChange(event: StorageEvent) {
  if (event.key === PHOTO_CLAIM_STORAGE_KEY) refresh()
}

watch(actorId, (id) => {
  photoClaimService.setCurrentActor(id)
})

onMounted(() => {
  photoClaimService.ensureInitialScenario()
  actorId.value = photoClaimService.getLedger().currentActorId
  refresh()
  window.addEventListener('storage', handleStorageChange)
})

onUnmounted(() => {
  window.removeEventListener('storage', handleStorageChange)
})
</script>

<style scoped>
.inspection-credential-panel {
  margin: 18px 0 22px;
  padding: 18px;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: 0 8px 24px rgb(25 46 38 / 5%);
}
.inspection-panel-head {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
  flex-wrap: wrap;
}
.inspection-panel-head h3 {
  margin: 0 0 6px;
  font-size: 20px;
  color: #173c32;
}
.inspection-panel-head p {
  margin: 0;
  max-width: 850px;
  color: var(--muted);
  font-size: 13px;
  line-height: 1.7;
}
.actor-switch {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--muted);
  min-width: 230px;
}
.actor-switch select {
  border: 1px solid #9eafa4;
  border-radius: 7px;
  padding: 9px 10px;
  font: inherit;
  background: #fff;
}
.inspection-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin: 14px 0;
}
.check-line {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: #344e40;
}
.credential-message {
  margin: 8px 0;
  padding: 9px 12px;
  border-radius: 8px;
  font-size: 13px;
}
.credential-message.success { background: #e8f4ec; color: #17603d; border: 1px solid #b7dcc4; }
.credential-message.error { background: #fdecec; color: #b42318; border: 1px solid #f2c2c2; }
.permission-notice {
  margin: 0 0 14px;
  padding: 10px 12px;
  border: 1px solid #e4b46a;
  background: #fff7e8;
  color: #8a5208;
  border-radius: 9px;
  font-size: 13px;
  line-height: 1.6;
}
.inspection-card-list {
  display: grid;
  gap: 14px;
}
.inspection-card {
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 16px;
  background: #fdfefd;
}
.inspection-card-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.inspection-card-head strong {
  font-size: 16px;
  color: #173c32;
}
.meta-line {
  display: block;
  margin-top: 3px;
  color: var(--muted);
  font-size: 12.5px;
}
.head-badges {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.badge {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  padding: 2px 9px;
  font-size: 12px;
  white-space: nowrap;
  background: #eef2f7;
  color: #475467;
}
.badge.ok { background: #e7f5ec; color: #17603d; }
.badge.warn { background: #fff3df; color: #8a5208; }
.badge.danger { background: #fdecec; color: #b42318; }
.badge.neutral { background: #eef2f7; color: #475467; }
.badge.muted { background: #f1f2f4; color: #667085; }
.credential-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 12px;
}
.credential-summary > div {
  border: 1px solid var(--border);
  border-radius: 10px;
  background: #f8faf8;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.credential-summary span {
  font-size: 12px;
  color: var(--muted);
}
.credential-summary strong {
  font: 600 22px/1.2 "IBM Plex Mono", monospace;
  color: #173c32;
}
.danger-number { color: #b42318 !important; }
.credential-block {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid #e6ebe7;
}
.credential-block h4 {
  margin: 0 0 8px;
  font-size: 14px;
  color: #173c32;
}
.reference-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 8px;
}
.reference-list li {
  border: 1px solid #e2e8e4;
  background: #fff;
  border-radius: 9px;
  padding: 9px 10px;
  display: grid;
  gap: 4px;
  font-size: 12.5px;
}
.photo-link {
  font-size: 14px;
  font-weight: 700;
  text-align: left;
}
.ref-meta {
  color: var(--muted);
  line-height: 1.55;
}
.inline-actions {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}
.pending-block {
  background: #fffaf2;
  border-radius: 10px;
  padding: 10px;
}
.later-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 10px;
}
.later-item {
  border: 1px solid #d9e2dc;
  border-radius: 10px;
  padding: 10px;
  background: #f8faf8;
}
.later-title {
  display: flex;
  gap: 6px;
  align-items: center;
  flex-wrap: wrap;
}
.later-item p {
  margin: 6px 0 0;
  font-size: 12px;
  line-height: 1.55;
  color: #344e40;
}
.responsibility-line strong {
  color: #173c32;
}
.reason {
  color: var(--muted);
}
.credential-small {
  font-family: "IBM Plex Mono", ui-monospace, monospace;
  font-size: 11px !important;
  word-break: break-all;
}
.blocker-box {
  margin-top: 12px;
  border: 1px solid #f2c2c2;
  background: #fdecec;
  color: #912018;
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 13px;
}
.blocker-box p {
  margin: 4px 0 0;
  line-height: 1.55;
}
.ready-box {
  margin-top: 12px;
  border: 1px solid #b7dcc4;
  background: #e8f4ec;
  color: #17603d;
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 13px;
}
.inspection-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 14px;
}
.full-credential {
  margin-top: 14px;
  border-top: 1px solid var(--border);
  padding-top: 12px;
}
.timeline-list {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  display: grid;
  gap: 8px;
}
.timeline-list li {
  border-left: 3px solid #708c70;
  background: #f8faf8;
  border-radius: 0 8px 8px 0;
  padding: 8px 10px;
  display: grid;
  gap: 3px;
  font-size: 12.5px;
}
.timeline-list span {
  color: var(--muted);
  line-height: 1.5;
}
.claim-reason {
  color: #8a5208;
}
.muted-text {
  color: var(--muted);
  font-size: 13px;
}
@media (max-width: 760px) {
  .inspection-credential-panel { padding: 12px; }
  .actor-switch { min-width: 0; width: 100%; }
  .credential-summary { grid-template-columns: 1fr; }
}
</style>
