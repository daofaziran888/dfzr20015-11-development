<template>
  <section class="claim-panel" data-testid="photo-claim-panel">
    <div class="claim-panel-head">
      <div>
        <h3>现场照片领用凭据 · 手机照片领用</h3>
        <p>
          文件名相同也不合并身份：每笔提交保留拍摄者、点位、采集时刻和拍摄凭据。
          同一拍摄凭据在同一点位只能有一份有效确认；换点位必须重新确认。
        </p>
      </div>
      <ClaimActorSwitch v-model="actorId" />
    </div>

    <div v-if="!actor.canClaim" class="permission-notice" data-testid="permission-notice">
      {{ actor.name }} 当前没有照片领用权限，只能查看本人尚待交接的材料；不能放行、确认或签收。
    </div>

    <div class="claim-toolbar">
      <button class="btn primary" data-testid="load-scenario" type="button" @click="loadScenario">
        载入同名交错演练
      </button>
      <button class="btn" data-testid="reload-ledger" type="button" @click="reloadLedger">
        从本机存储重读
      </button>
      <button class="btn ghost danger-btn" data-testid="reset-ledger" type="button" @click="resetLedger">
        清空领用台账
      </button>
      <a class="btn" data-testid="open-desk-mobile" href="/desk/index.html" target="_blank" rel="noreferrer">
        /desk 手机入口
      </a>
      <span class="storage-hint">台账保存在本机 localStorage，关闭相册页面或重开浏览器后仍可继续。</span>
    </div>

    <p v-if="message" class="claim-message success" data-testid="claim-message">{{ message }}</p>
    <p v-if="errorMessage" class="claim-message error" data-testid="claim-error">{{ errorMessage }}</p>

    <div class="claim-stat-row">
      <article class="claim-stat">
        <span>可见照片提交</span>
        <strong data-testid="stat-photo-count">{{ visiblePhotos.length }}</strong>
      </article>
      <article class="claim-stat">
        <span>同名文件来源组</span>
        <strong data-testid="stat-same-name-groups">{{ sameNameGroupCount }}</strong>
      </article>
      <article class="claim-stat">
        <span>待认领 / 补证</span>
        <strong data-testid="stat-pending-photo">{{ pendingPhotoCount }}</strong>
      </article>
      <article class="claim-stat">
        <span>待回执领用</span>
        <strong data-testid="stat-pending-claim">{{ pendingClaimCount }}</strong>
      </article>
      <article class="claim-stat">
        <span>有效归属确认</span>
        <strong data-testid="stat-confirmed">{{ confirmedCount }}</strong>
      </article>
    </div>

    <form class="photo-upload-form" data-testid="photo-upload-form" @submit.prevent="submitPhotoForm">
      <div class="form-title-row">
        <h4>手机传图 / 原采集者补报</h4>
        <span v-if="supplementTarget" class="supplement-banner" data-testid="supplement-banner">
          正在为 {{ supplementTarget.fileName }}（{{ supplementTarget.submissionNo }}）继续补证，将生成新的提交与拍摄时刻
          <button class="link" type="button" @click="cancelSupplement">取消补证</button>
        </span>
      </div>
      <div class="form-grid">
        <label class="create-field">
          <span>文件名（允许同名）</span>
          <input v-model="form.fileName" data-testid="photo-file-name" required placeholder="例如：田间现场照片.jpg" />
        </label>
        <label class="create-field">
          <span>手机照片</span>
          <input
            ref="fileInputRef"
            type="file"
            accept="image/*"
            capture="environment"
            data-testid="photo-file-input"
            @change="onFileSelected"
          />
          <small v-if="selectedFile" class="file-hint">已选择 {{ selectedFile.name }}（仅登记元数据，不伪造影像内容）</small>
        </label>
        <label class="create-field">
          <span>拍摄者</span>
          <select v-model="form.photographerId" data-testid="photo-photographer">
            <option v-for="person in CLAIM_ACTORS" :key="person.id" :value="person.id">{{ person.name }}</option>
          </select>
        </label>
        <label class="create-field">
          <span>采集时刻</span>
          <input v-model="form.capturedAt" type="datetime-local" step="1" data-testid="photo-captured-at" required />
        </label>
        <label class="create-field">
          <span>点位编号</span>
          <input v-model="form.pointCode" data-testid="photo-point-code" required placeholder="例如：A01" />
        </label>
        <label class="create-field">
          <span>点位名称</span>
          <input v-model="form.pointName" data-testid="photo-point-name" required placeholder="例如：A01地块东南角" />
        </label>
        <label class="create-field">
          <span>拍摄凭据（留空自动生成；复用时粘贴同一凭据）</span>
          <input v-model="form.captureCredential" data-testid="photo-capture-credential" placeholder="CAP-..." />
        </label>
        <label class="create-field">
          <span>后到影像接收责任人</span>
          <select v-model="form.receiverId" data-testid="photo-receiver">
            <option v-for="person in CLAIM_ACTORS" :key="person.id" :value="person.id">{{ person.name }}</option>
          </select>
        </label>
        <label class="create-field">
          <span>文件大小</span>
          <input v-model="form.fileSize" data-testid="photo-file-size" placeholder="例如：4.2MB" />
        </label>
        <label class="create-field span-2">
          <span>影像说明 / 补证说明</span>
          <input v-model="form.note" data-testid="photo-note" placeholder="拍摄内容、补报原因、交接说明" />
        </label>
      </div>
      <label class="check-line">
        <input v-model="form.pendingReceipt" type="checkbox" data-testid="photo-pending-receipt" />
        上传后模拟“照片上传回执尚未返回”
      </label>
      <div class="page-actions">
        <button class="btn primary" type="submit" data-testid="submit-photo" :disabled="busy">
          {{ busy ? '处理中…' : '手机传图并建立领用凭据' }}
        </button>
      </div>
    </form>

    <div class="claim-filter-bar">
      <input
        v-model="filterText"
        data-testid="claim-filter"
        placeholder="搜索文件名、拍摄者、点位、拍摄凭据或提交编号"
      />
      <select v-model="statusFilter" data-testid="claim-status-filter">
        <option value="全部">全部状态</option>
        <option value="待认领">待认领</option>
        <option value="领用放行">手机已放行</option>
        <option value="确认中">巡检待回执</option>
        <option value="已确认归属">已确认归属</option>
        <option value="领用未发生">领用未发生</option>
      </select>
    </div>

    <div class="photo-grid">
      <article
        v-for="photo in filteredPhotos"
        :key="photo.id"
        class="photo-card"
        :class="{ focused: focusPhotoId === photo.id }"
        :data-testid="`photo-card-${photo.id}`"
        :data-photo-id="photo.id"
        :data-status="photo.status"
      >
        <header class="photo-card-head">
          <strong data-testid="photo-file-name">{{ photo.fileName }}</strong>
          <span v-if="nameCount(photo.fileName) > 1" class="badge warn" data-testid="same-name-badge">
            同名 {{ nameCount(photo.fileName) }} 笔来源
          </span>
          <span class="badge" :class="photoStatusClass(photo.status)">{{ photo.status }}</span>
        </header>

        <dl class="photo-meta">
          <div><dt>提交编号</dt><dd>{{ photo.submissionNo }}</dd></div>
          <div><dt>拍摄者</dt><dd>{{ photo.photographerName }}（{{ photo.photographerId }}）</dd></div>
          <div><dt>点位</dt><dd>{{ photo.pointCode }} · {{ photo.pointName }}</dd></div>
          <div><dt>采集时刻</dt><dd>{{ photo.capturedAt }}</dd></div>
          <div class="credential-row">
            <dt>拍摄凭据</dt>
            <dd class="credential-text" :title="photo.captureCredential" data-testid="photo-capture-value">
              {{ photo.captureCredential }}
            </dd>
          </div>
          <div><dt>上传</dt><dd>{{ photo.uploadChannel }} · {{ photo.uploadedAt }} · {{ photo.fileSize || '大小未登记' }}</dd></div>
          <div><dt>接收责任</dt><dd>{{ photo.receiverName || '待指定接收人' }}</dd></div>
          <div v-if="photo.note"><dt>说明</dt><dd>{{ photo.note }}</dd></div>
        </dl>

        <div class="photo-actions">
          <button
            class="btn"
            type="button"
            :data-testid="`phone-claim-open-${photo.id}`"
            :disabled="!actor.canClaim"
            @click="openClaimModal(photo, '手机')"
          >
            手机领用
          </button>
          <button
            class="btn primary"
            type="button"
            :data-testid="`inspection-claim-open-${photo.id}`"
            :disabled="!actor.canClaim"
            @click="openClaimModal(photo, '巡检确认')"
          >
            巡检确认归属
          </button>
          <button class="btn ghost" type="button" :data-testid="`supplement-${photo.id}`" @click="startSupplement(photo)">
            继续补证
          </button>
          <button class="link" type="button" :data-testid="`detail-${photo.id}`" @click="openDetail(photo.id)">
            凭据流水
          </button>
        </div>

        <div v-if="claimsForPhoto(photo.id).length" class="claim-history">
          <h5>同一拍摄凭据的领用交错记录</h5>
          <ul class="claim-list">
            <li
              v-for="claim in claimsForPhoto(photo.id)"
              :key="claim.id"
              class="claim-item"
              :data-testid="`claim-row-${claim.id}`"
              :data-status="claim.status"
            >
              <div class="claim-line">
                <span class="claim-no">{{ claim.claimNo }}</span>
                <span class="claim-channel">{{ claim.channel }}</span>
                <span>{{ claim.actor.name }} 领用</span>
                <span class="claim-point">{{ claim.pointCode }} {{ claim.pointName }}</span>
                <span class="badge" :class="claimStatusClass(claim.status)">{{ claim.status }}</span>
                <span v-if="claim.receiptNo" class="receipt-no">回执 {{ claim.receiptNo }}</span>
              </div>
              <div class="claim-time">请求 {{ claim.requestedAt }}<template v-if="claim.confirmedAt"> · 确认 {{ claim.confirmedAt }}</template></div>
              <div v-if="claim.reason" class="claim-reason">{{ claim.reason }}</div>
              <div v-if="actor.canClaim" class="claim-row-actions">
                <button
                  v-if="claim.status === '手机已放行' || claim.status === '巡检待回执'"
                  class="link"
                  type="button"
                  :data-testid="`continue-claim-${claim.id}`"
                  @click="continueClaim(claim)"
                >
                  继续确认回执
                </button>
                <template v-if="voidConfirmId === claim.id">
                  <button class="link danger" type="button" :data-testid="`confirm-void-${claim.id}`" @click="confirmVoid(claim)">
                    确认查明未发生
                  </button>
                  <button class="link" type="button" @click="voidConfirmId = null">取消</button>
                </template>
                <button
                  v-else-if="claim.status === '手机已放行' || claim.status === '巡检待回执'"
                  class="link danger"
                  type="button"
                  :data-testid="`void-claim-${claim.id}`"
                  @click="voidConfirmId = claim.id"
                >
                  查明领用未发生
                </button>
              </div>
            </li>
          </ul>
        </div>
      </article>

      <div v-if="!filteredPhotos.length" class="empty-state claim-empty" data-testid="photo-empty">
        当前筛选下没有照片材料。{{ actor.canClaim ? '可使用上方手机传图，或载入同名交错演练。' : '无领用权限人员仅能看到本人尚待交接的材料。' }}
      </div>
    </div>

    <div v-if="claimModal" class="modal-backdrop" data-testid="claim-modal" @click.self="closeClaimModal">
      <form class="modal claim-modal" @submit.prevent="submitClaimModal">
        <h3>{{ claimModal.channel === '手机' ? '手机端放行照片领用' : '田间巡检确认照片归属' }}</h3>
        <p class="modal-context">
          {{ claimModal.photo.fileName }} · {{ claimModal.photo.photographerName }} ·
          {{ claimModal.photo.pointCode }} {{ claimModal.photo.pointName }} · {{ claimModal.photo.capturedAt }}
        </p>
        <label class="create-field">
          <span>关联待签巡检</span>
          <select v-model="claimForm.inspectionId" data-testid="claim-inspection-select">
            <option value="">不关联巡检（仅登记点位归属）</option>
            <option v-for="row in inspectionRows" :key="row.id" :value="String(row.id)">
              {{ row['登记编号'] }} · {{ row['巡检日期'] }} · {{ row['负责人'] }}（{{ row.status }}）
            </option>
          </select>
        </label>
        <div class="form-grid">
          <label class="create-field">
            <span>确认点位编号</span>
            <input v-model="claimForm.pointCode" data-testid="claim-point-code" required />
          </label>
          <label class="create-field">
            <span>确认点位名称</span>
            <input v-model="claimForm.pointName" data-testid="claim-point-name" required />
          </label>
        </div>
        <label class="check-line">
          <input v-model="claimForm.pointChanged" type="checkbox" data-testid="claim-point-changed" />
          确认点位与拍摄点位不同，按另一个巡检点重新确认归属
        </label>
        <p v-if="claimForm.pointChanged" class="warning-text">
          跨点位使用新的「拍摄凭据 + 点位」唯一范围；原点位的有效确认不会被覆盖。
        </p>
        <div class="page-actions">
          <button class="btn" type="button" @click="closeClaimModal">取消</button>
          <button class="btn primary" type="submit" data-testid="submit-claim-modal" :disabled="busy">
            {{ claimModal.channel === '手机' ? '放行领用（生成待回执凭据）' : '确认归属并生成回执' }}
          </button>
        </div>
      </form>
    </div>

    <div v-if="detailPhoto" class="modal-backdrop" data-testid="photo-detail-modal" @click.self="detailPhotoId = null">
      <div class="modal detail-modal">
        <div class="detail-head">
          <h3>照片领用凭据流水</h3>
          <button class="btn ghost" type="button" data-testid="close-detail" @click="detailPhotoId = null">关闭</button>
        </div>
        <dl class="photo-meta">
          <div><dt>文件</dt><dd>{{ detailPhoto.fileName }}</dd></div>
          <div><dt>拍摄者</dt><dd>{{ detailPhoto.photographerName }}</dd></div>
          <div><dt>点位</dt><dd>{{ detailPhoto.pointCode }} {{ detailPhoto.pointName }}</dd></div>
          <div><dt>采集时刻</dt><dd>{{ detailPhoto.capturedAt }}</dd></div>
          <div><dt>拍摄凭据</dt><dd class="credential-text">{{ detailPhoto.captureCredential }}</dd></div>
        </dl>

        <h4>有效确认范围</h4>
        <ul v-if="detailPhoto.confirmations.length" class="timeline-list">
          <li v-for="item in detailPhoto.confirmations" :key="item.scopeKey">
            <strong>{{ item.pointCode }} {{ item.pointName }}</strong>
            <span>{{ item.inspectionCode || '未关联巡检' }} · 回执 {{ item.receiptNo }} · {{ item.confirmedAt }}</span>
          </li>
        </ul>
        <p v-else class="muted-text">尚无有效归属确认。</p>

        <h4>领用尝试与回执</h4>
        <ul class="timeline-list">
          <li v-for="claim in detailClaims" :key="claim.id">
            <strong>{{ claim.claimNo }} · {{ claim.channel }} · {{ claim.status }}</strong>
            <span>{{ claim.actor.name }} · {{ claim.pointCode }} · 请求 {{ claim.requestedAt }}<template v-if="claim.receiptNo"> · {{ claim.receiptNo }}</template></span>
            <span v-if="claim.reason" class="claim-reason">{{ claim.reason }}</span>
          </li>
          <li v-for="receipt in detailReceipts" :key="receipt.id">
            <strong>{{ receipt.receiptNo }} · {{ receipt.kind }} · {{ receipt.status }}</strong>
            <span>{{ receipt.responsibilityName }} · {{ receipt.createdAt }}<template v-if="receipt.message"> · {{ receipt.message }}</template></span>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import ClaimActorSwitch from '@/components/ClaimActorSwitch.vue'
import { listRows } from '@/data/local-store'
import { PHOTO_CLAIM_STORAGE_KEY } from '@/data/photo-claim-store'
import { photoClaimService } from '@/api/photo-claim-service'
import {
  CLAIM_ACTORS,
  actorById,
  fileNameKey,
  visiblePhotos,
  type ClaimChannel,
  type PhotoClaim,
  type PhotoClaimLedger,
  type PhotoSubmission,
  type ClaimMutationResult,
} from '@/domain/photo-claim'
import { DEMO_INSPECTION_CODE } from '@/domain/photo-claim-scenario'
import type { EntryRow } from '@/data/types'

const route = useRoute()
const ledger = ref<PhotoClaimLedger>(photoClaimService.getLedger())
const actorId = ref(ledger.value.currentActorId)
const actor = computed(() => actorById(actorId.value))
const busy = ref(false)
const message = ref('')
const errorMessage = ref('')
const filterText = ref('')
const statusFilter = ref('全部')
const fileInputRef = ref<HTMLInputElement | null>(null)
const selectedFile = ref<File | null>(null)
const supplementTargetId = ref<string | null>(null)
const detailPhotoId = ref<string | null>(null)
const focusPhotoId = ref<string | null>(null)
const voidConfirmId = ref<string | null>(null)
const inspectionRows = ref<EntryRow[]>(listRows('inspection'))

const form = reactive({
  fileName: '田间现场照片.jpg',
  photographerId: 'inspector-zhang',
  capturedAt: currentDateTimeLocal(),
  pointCode: 'A01',
  pointName: 'A01地块东南角',
  captureCredential: '',
  receiverId: 'inspector-li',
  fileSize: '',
  note: '',
  pendingReceipt: false,
})

const claimModal = ref<{ photo: PhotoSubmission; channel: ClaimChannel } | null>(null)
const claimForm = reactive({
  inspectionId: '',
  pointCode: '',
  pointName: '',
  pointChanged: false,
})

const supplementTarget = computed(() => ledger.value.photos.find((photo) => photo.id === supplementTargetId.value) ?? null)
const visiblePhotoList = computed(() => visiblePhotos(ledger.value, actor.value))
const sameNameGroupCount = computed(
  () => new Set(visiblePhotoList.value.map((photo) => fileNameKey(photo.fileName))).size,
)
const pendingPhotoCount = computed(
  () => visiblePhotoList.value.filter((photo) => photo.status === '待认领' || photo.status === '领用放行' || photo.status === '确认中').length,
)
const visibleClaimIds = computed(() => new Set(visiblePhotoList.value.map((photo) => photo.id)))
const pendingClaimCount = computed(
  () =>
    ledger.value.claims.filter(
      (claim) => visibleClaimIds.value.has(claim.photoId) && (claim.status === '手机已放行' || claim.status === '巡检待回执'),
    ).length,
)
const confirmedCount = computed(
  () => ledger.value.claims.filter((claim) => visibleClaimIds.value.has(claim.photoId) && claim.status === '已确认').length,
)

const filteredPhotos = computed(() => {
  const keyword = filterText.value.trim().toLowerCase()
  return visiblePhotoList.value
    .filter((photo) => (statusFilter.value === '全部' ? true : photo.status === statusFilter.value))
    .filter((photo) => {
      if (!keyword) return true
      return [
        photo.id,
        photo.submissionNo,
        photo.fileName,
        photo.captureCredential,
        photo.photographerName,
        photo.photographerId,
        photo.pointCode,
        photo.pointName,
        photo.capturedAt,
        photo.note ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(keyword)
    })
    .sort((a, b) => b.uploadedInstant - a.uploadedInstant)
})

const detailPhoto = computed(() => ledger.value.photos.find((photo) => photo.id === detailPhotoId.value) ?? null)
const detailClaims = computed(() =>
  detailPhoto.value
    ? ledger.value.claims.filter((claim) => claim.photoId === detailPhoto.value?.id).sort((a, b) => a.requestedAt.localeCompare(b.requestedAt))
    : [],
)
const detailReceipts = computed(() =>
  detailPhoto.value
    ? ledger.value.receipts.filter((receipt) => receipt.photoId === detailPhoto.value?.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    : [],
)

function currentDateTimeLocal(): string {
  const date = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function refresh() {
  ledger.value = photoClaimService.getLedger()
  inspectionRows.value = listRows('inspection')
}

function showResult(result: ClaimMutationResult, successText?: string) {
  if (!result.ok) {
    errorMessage.value = result.message
    message.value = ''
  } else {
    errorMessage.value = ''
    message.value = successText ?? result.message
  }
  refresh()
}

function nameCount(fileName: string): number {
  const key = fileNameKey(fileName)
  return visiblePhotoList.value.filter((photo) => fileNameKey(photo.fileName) === key).length
}

function claimsForPhoto(photoId: string): PhotoClaim[] {
  return ledger.value.claims
    .filter((claim) => claim.photoId === photoId)
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))
}

function photoStatusClass(status: PhotoSubmission['status']): string {
  if (status === '已确认归属') return 'ok'
  if (status === '待认领') return 'neutral'
  if (status === '领用未发生') return 'muted'
  return 'warn'
}

function claimStatusClass(status: PhotoClaim['status']): string {
  if (status === '已确认') return 'ok'
  if (status === '已驳回' || status === '领用未发生') return 'danger'
  return 'warn'
}

function onFileSelected(event: Event) {
  const input = event.target as HTMLInputElement
  selectedFile.value = input.files?.[0] ?? null
  if (selectedFile.value) {
    form.fileName = selectedFile.value.name
    form.fileSize = `${(selectedFile.value.size / 1024 / 1024).toFixed(1)}MB`
  }
}

function startSupplement(photo: PhotoSubmission) {
  supplementTargetId.value = photo.id
  form.fileName = photo.fileName
  form.photographerId = photo.photographerId
  form.pointCode = photo.pointCode
  form.pointName = photo.pointName
  form.capturedAt = currentDateTimeLocal()
  form.captureCredential = ''
  form.receiverId = photo.receiverId ?? actorId.value
  form.note = `针对 ${photo.submissionNo} 继续补证：`
  errorMessage.value = ''
  message.value = ''
  void nextTick(() => document.querySelector('.photo-upload-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
}

function cancelSupplement() {
  supplementTargetId.value = null
  form.note = ''
}

async function submitPhotoForm() {
  busy.value = true
  errorMessage.value = ''
  message.value = ''
  try {
    const photographer = actorById(form.photographerId)
    const receiver = actorById(form.receiverId)
    const result = photoClaimService.submitPhoto({
      fileName: form.fileName,
      photographerId: photographer.id,
      photographerName: photographer.name,
      pointCode: form.pointCode,
      pointName: form.pointName,
      capturedAt: form.capturedAt,
      captureCredential: form.captureCredential,
      uploadChannel: '手机',
      fileSize: form.fileSize,
      note: form.note,
      supplementTo: supplementTargetId.value ?? undefined,
      receiverId: receiver.id,
      receiverName: receiver.name,
      uploadReceiptStatus: form.pendingReceipt ? '待返回' : '已返回',
    })
    showResult(result)
    if (result.ok) {
      form.captureCredential = ''
      form.note = ''
      form.pendingReceipt = false
      selectedFile.value = null
      if (fileInputRef.value) fileInputRef.value.value = ''
      supplementTargetId.value = null
      if (result.photo) focusPhotoId.value = result.photo.id
    }
  } finally {
    busy.value = false
  }
}

function openClaimModal(photo: PhotoSubmission, channel: ClaimChannel) {
  claimModal.value = { photo, channel }
  const demoInspection = inspectionRows.value.find((row) => String(row['登记编号']) === DEMO_INSPECTION_CODE)
  claimForm.inspectionId = demoInspection ? String(demoInspection.id) : ''
  claimForm.pointCode = photo.pointCode
  claimForm.pointName = photo.pointName
  claimForm.pointChanged = false
  errorMessage.value = ''
  message.value = ''
}

function closeClaimModal() {
  claimModal.value = null
}

async function submitClaimModal() {
  if (!claimModal.value) return
  const photo = claimModal.value.photo
  busy.value = true
  errorMessage.value = ''
  message.value = ''
  try {
    const inspection = inspectionRows.value.find((row) => String(row.id) === claimForm.inspectionId)
    const payload = {
      photoId: photo.id,
      channel: claimModal.value.channel,
      actor: actor.value,
      inspectionId: claimForm.inspectionId ? Number(claimForm.inspectionId) : undefined,
      inspectionCode: inspection ? String(inspection['登记编号']) : undefined,
      pointCode: claimForm.pointCode,
      pointName: claimForm.pointName,
      pointChanged: claimForm.pointChanged,
    }
    const result = claimModal.value.channel === '手机'
      ? photoClaimService.requestClaim(payload)
      : photoClaimService.confirmOwnership(payload)
    showResult(result)
    if (result.ok) claimModal.value = null
  } finally {
    busy.value = false
  }
}

function continueClaim(claim: PhotoClaim) {
  const result = photoClaimService.confirmClaim(claim.id, actor.value)
  voidConfirmId.value = null
  showResult(result)
}

function confirmVoid(claim: PhotoClaim) {
  const result = photoClaimService.voidClaim(claim.id, actor.value)
  voidConfirmId.value = null
  showResult(result)
}

function openDetail(photoId: string) {
  detailPhotoId.value = photoId
}

function loadScenario() {
  busy.value = true
  try {
    ledger.value = photoClaimService.loadScenario()
    actorId.value = ledger.value.currentActorId
    inspectionRows.value = listRows('inspection')
    message.value = '已载入同名两笔提交与同一拍摄凭据的两次领用；可关闭页面后重新打开，台账仍在。'
    errorMessage.value = ''
    focusPhotoId.value = ledger.value.photos[0]?.id ?? null
  } finally {
    busy.value = false
  }
}

function reloadLedger() {
  refresh()
  message.value = '已从本机 localStorage 重读领用台账，未返回的领用仍可继续确认或核查。'
  errorMessage.value = ''
}

function resetLedger() {
  ledger.value = photoClaimService.resetLedger()
  actorId.value = ledger.value.currentActorId
  message.value = '领用台账已清空；通用影像相册记录不受影响。'
  errorMessage.value = ''
  detailPhotoId.value = null
  focusPhotoId.value = null
}

function applyRouteQuery() {
  const raw = route.query.photoId ?? route.query.captureCredential
  if (!raw) return
  const key = String(raw)
  const photo = ledger.value.photos.find((item) => item.id === key || item.captureCredential === key)
  if (photo) {
    focusPhotoId.value = photo.id
    detailPhotoId.value = photo.id
    void nextTick(() => document.querySelector(`[data-photo-id="${photo.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
  }
}

function handleStorageChange(event: StorageEvent) {
  if (event.key === PHOTO_CLAIM_STORAGE_KEY) refresh()
}

watch(actorId, (id) => {
  photoClaimService.setCurrentActor(id)
})

onMounted(() => {
  ledger.value = photoClaimService.ensureInitialScenario()
  actorId.value = ledger.value.currentActorId
  inspectionRows.value = listRows('inspection')
  applyRouteQuery()
  window.addEventListener('storage', handleStorageChange)
})

onUnmounted(() => {
  window.removeEventListener('storage', handleStorageChange)
})

watch(() => route.query, applyRouteQuery)
</script>

<style scoped>
.claim-panel {
  margin: 18px 0 22px;
  padding: 18px;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: 0 8px 24px rgb(25 46 38 / 5%);
}
.claim-panel-head {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
  flex-wrap: wrap;
}
.claim-panel-head h3 {
  margin: 0 0 6px;
  font-size: 20px;
  color: #173c32;
}
.claim-panel-head p {
  margin: 0;
  max-width: 820px;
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
.actor-switch select,
.claim-filter-bar input,
.claim-filter-bar select,
.photo-upload-form input,
.photo-upload-form select {
  width: 100%;
  border: 1px solid #9eafa4;
  border-radius: 7px;
  padding: 9px 10px;
  font: inherit;
  background: #fff;
}
.permission-notice {
  margin-top: 12px;
  padding: 10px 12px;
  border: 1px solid #e4b46a;
  background: #fff7e8;
  color: #8a5208;
  border-radius: 9px;
  font-size: 13px;
}
.claim-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin: 14px 0;
}
.storage-hint {
  color: var(--muted);
  font-size: 12px;
}
.danger-btn {
  color: #b42318;
}
.claim-toolbar a.btn {
  display: inline-flex;
  align-items: center;
  text-decoration: none;
}
.claim-message {
  margin: 8px 0;
  padding: 9px 12px;
  border-radius: 8px;
  font-size: 13px;
}
.claim-message.success {
  background: #e8f4ec;
  color: #17603d;
  border: 1px solid #b7dcc4;
}
.claim-message.error {
  background: #fdecec;
  color: #b42318;
  border: 1px solid #f2c2c2;
}
.claim-stat-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 10px;
  margin: 14px 0;
}
.claim-stat {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 12px;
  background: #f8faf8;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.claim-stat span {
  font-size: 12px;
  color: var(--muted);
}
.claim-stat strong {
  font: 600 24px/1.2 "IBM Plex Mono", monospace;
  color: #173c32;
}
.photo-upload-form {
  border: 1px dashed #9db8aa;
  background: #f7faf7;
  border-radius: 12px;
  padding: 14px;
  margin-bottom: 16px;
}
.form-title-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: center;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.photo-upload-form h4,
.claim-panel h4,
.claim-panel h5 {
  margin: 0;
  color: #173c32;
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.form-grid .span-2 {
  grid-column: span 2;
}
.file-hint {
  display: block;
  margin-top: 4px;
  color: var(--muted);
}
.check-line {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 10px 0;
  font-size: 13px;
  color: #344e40;
}
.supplement-banner {
  font-size: 12px;
  color: #8a5208;
  background: #fff7e8;
  border: 1px solid #e4b46a;
  border-radius: 999px;
  padding: 5px 10px;
}
.claim-filter-bar {
  display: grid;
  grid-template-columns: 1fr 180px;
  gap: 10px;
  margin-bottom: 14px;
}
.photo-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
  gap: 14px;
}
.photo-card {
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 14px;
  background: #fff;
  display: flex;
  flex-direction: column;
  gap: 10px;
  transition: box-shadow 0.15s, border-color 0.15s;
}
.photo-card.focused {
  border-color: #ab6e29;
  box-shadow: 0 0 0 3px rgb(171 110 41 / 18%);
}
.photo-card-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.photo-card-head strong {
  font-size: 15px;
  word-break: break-all;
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
.photo-meta {
  margin: 0;
  display: grid;
  gap: 6px;
}
.photo-meta > div {
  display: grid;
  grid-template-columns: 82px minmax(0, 1fr);
  gap: 8px;
  font-size: 12.5px;
  line-height: 1.5;
}
.photo-meta dt {
  color: var(--muted);
}
.photo-meta dd {
  margin: 0;
  word-break: break-all;
}
.credential-text {
  font-family: "IBM Plex Mono", ui-monospace, monospace;
  font-size: 11.5px;
  color: #344e40;
}
.photo-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.photo-actions .btn {
  min-height: 36px;
  padding: 6px 10px;
  font-size: 13px;
}
.claim-history {
  border-top: 1px solid var(--border);
  padding-top: 10px;
}
.claim-history h5 {
  font-size: 13px;
  margin-bottom: 8px;
}
.claim-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 8px;
}
.claim-item {
  border: 1px solid #e2e8e4;
  background: #fbfcfb;
  border-radius: 9px;
  padding: 9px;
}
.claim-line {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 8px;
  align-items: center;
  font-size: 12px;
}
.claim-no,
.receipt-no {
  font-family: "IBM Plex Mono", ui-monospace, monospace;
  color: #173c32;
}
.claim-channel {
  background: #e6ede7;
  border-radius: 5px;
  padding: 1px 6px;
}
.claim-time {
  margin-top: 4px;
  color: var(--muted);
  font-size: 11.5px;
}
.claim-reason {
  margin-top: 5px;
  color: #8a5208;
  font-size: 12px;
  line-height: 1.5;
}
.claim-row-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 6px;
}
.link.danger {
  color: #b42318;
}
.claim-empty {
  grid-column: 1 / -1;
  padding: 28px;
}
.modal-context {
  background: #f4f7f5;
  border-radius: 8px;
  padding: 9px 11px;
  font-size: 13px;
  line-height: 1.6;
  color: #344e40;
}
.warning-text {
  color: #8a5208;
  font-size: 12.5px;
  line-height: 1.6;
}
.detail-modal {
  width: min(760px, 100%);
}
.detail-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}
.timeline-list {
  list-style: none;
  margin: 8px 0 16px;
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
.muted-text {
  color: var(--muted);
  font-size: 13px;
}
@media (max-width: 760px) {
  .claim-panel {
    padding: 12px;
  }
  .form-grid {
    grid-template-columns: 1fr;
  }
  .form-grid .span-2 {
    grid-column: auto;
  }
  .claim-filter-bar {
    grid-template-columns: 1fr;
  }
  .photo-grid {
    grid-template-columns: 1fr;
  }
  .actor-switch {
    min-width: 0;
    width: 100%;
  }
}
</style>
