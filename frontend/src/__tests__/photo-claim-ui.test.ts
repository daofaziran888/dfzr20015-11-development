import { nextTick, type Component } from 'vue'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it } from 'vitest'

import PhotoClaimPanel from '@/components/PhotoClaimPanel.vue'
import InspectionPhotoReceiptPanel from '@/components/InspectionPhotoReceiptPanel.vue'
import { listRows, resetRows } from '@/data/local-store'

async function mountAt(component: Component, path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<div />' } },
      { path, component },
    ],
  })
  await router.push(path)
  await router.isReady()
  const wrapper = mount(component, { global: { plugins: [router] } })
  await nextTick()
  await nextTick()
  return wrapper
}

describe('照片领用界面交错流程', () => {
  beforeEach(() => {
    window.localStorage.clear()
    resetRows('inspection')
  })

  it('影像相册显示同名两笔来源，并可处理同一凭据的两次领用', async () => {
    const wrapper = await mountAt(PhotoClaimPanel, '/photo_album')

    expect(wrapper.find('[data-testid="photo-claim-panel"]').exists()).toBe(true)

    const photoCards = wrapper.findAll('[data-photo-id]')
    expect(photoCards).toHaveLength(2)
    expect(wrapper.text()).toContain('同名 2 笔来源')
    expect(wrapper.text()).toContain('CAP-DEMO-A01-0810-ZS')
    expect(wrapper.text()).toContain('CAP-DEMO-A01-0942-ZS')
    expect(wrapper.text()).toContain('A01地块东南角')
    expect(wrapper.text()).toContain('A01地块中心')

    // 巡检确认页的那份领用先取得回执。
    const inspectionContinue = wrapper.find('[data-testid="continue-claim-CLAIM-000007"]')
    expect(inspectionContinue.exists()).toBe(true)
    await inspectionContinue.trigger('click')
    await nextTick()
    expect(wrapper.find('[data-testid="claim-message"]').text()).toContain('QRS-')

    // 手机端仍挂着同一凭据的放行记录，按重开核查流程标记为未发生。
    const voidButton = wrapper.find('[data-testid="void-claim-CLAIM-000006"]')
    expect(voidButton.exists()).toBe(true)
    await voidButton.trigger('click')
    await nextTick()
    const confirmVoid = wrapper.find('[data-testid="confirm-void-CLAIM-000006"]')
    await confirmVoid.trigger('click')
    await nextTick()
    expect(wrapper.find('[data-testid="claim-message"]').text()).toContain('没有发生有效领用')

    wrapper.unmount()
  })

  it('巡检页返回回执、处理重复领用并完成无重复签收', async () => {
    const wrapper = await mountAt(InspectionPhotoReceiptPanel, '/inspection')

    const card = wrapper.find('[data-testid="inspection-credential-6"]')
    expect(card.exists()).toBe(true)
    expect(card.find('[data-testid="blocker-count"]').text()).toBe('3')

    await wrapper.find('[data-testid="return-receipt-RCPT-000005"]').trigger('click')
    await nextTick()

    // 手机领用先确认；巡检确认页的同一凭据随后成为重复尝试并被驳回。
    await wrapper.find('[data-testid="inspection-continue-claim-CLAIM-000006"]').trigger('click')
    await nextTick()
    await wrapper.find('[data-testid="inspection-continue-claim-CLAIM-000007"]').trigger('click')
    await nextTick()

    expect(wrapper.find('[data-testid="inspection-sign-error"]').text()).toContain('同一点位已有有效确认')
    expect(wrapper.find('[data-testid="blocker-count"]').text()).toBe('0')
    expect(wrapper.find('[data-testid="sign-ready"]').exists()).toBe(true)

    await wrapper.find('[data-testid="sign-inspection-6"]').trigger('click')
    await nextTick()
    await nextTick()

    expect(wrapper.find('[data-testid="inspection-sign-message"]').text()).toContain('签收完成')
    expect(wrapper.emitted('signed')).toHaveLength(1)
    expect(listRows('inspection').find((row) => Number(row.id) === 6)?.status).toBe('已确认')

    wrapper.unmount()
  })

  it('无领用权限人员在相册只看到本人尚待交接材料', async () => {
    const wrapper = await mountAt(PhotoClaimPanel, '/photo_album')

    await wrapper.find('[data-testid="claim-actor-select"]').setValue('viewer-zhao')
    await nextTick()

    expect(wrapper.find('[data-testid="permission-notice"]').text()).toContain('赵六')
    expect(wrapper.findAll('[data-photo-id]')).toHaveLength(0)
    expect(wrapper.find('[data-testid="photo-empty"]').text()).toContain('本人尚待交接的材料')

    wrapper.unmount()
  })

  it('无领用权限人员在巡检签收页看不到他人凭据卡片', async () => {
    const wrapper = await mountAt(InspectionPhotoReceiptPanel, '/inspection')

    await wrapper.find('[data-testid="claim-actor-select"]').setValue('viewer-zhao')
    await nextTick()

    expect(wrapper.find('[data-testid="inspection-permission-notice"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid^="inspection-credential-"]')).toHaveLength(0)

    wrapper.unmount()
  })
})
