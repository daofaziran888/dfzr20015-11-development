import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'

import App from '@/App.vue'
import router from '@/router'
import { resetRows } from '@/data/local-store'

describe('App smoke', () => {
  beforeEach(() => {
    window.localStorage.clear()
    resetRows('inspection')
  })

  it('renders photo album and inspection panels through the real router', async () => {
    router.push('/photo_album')
    await router.isReady()
    const wrapper = mount(App, { global: { plugins: [router] } })
    await nextTick()
    await new Promise((resolve) => setTimeout(resolve, 50))
    await nextTick()

    expect(wrapper.find('[data-testid="photo-claim-panel"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-photo-id]').length).toBe(2)

    await router.push('/inspection')
    await nextTick()
    await new Promise((resolve) => setTimeout(resolve, 50))
    await nextTick()

    expect(wrapper.find('[data-testid="inspection-photo-panel"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="inspection-credential-6"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
