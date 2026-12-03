<script setup lang="ts">
import { CLAIM_ACTORS, actorById, type ClaimActor } from '@/domain/photo-claim'

const props = defineProps<{ modelValue: string; disabled?: boolean }>()
const emit = defineEmits<{
  'update:modelValue': [value: string]
  change: [actor: ClaimActor]
}>()

function onChange(event: Event) {
  const id = (event.target as HTMLSelectElement).value
  emit('update:modelValue', id)
  emit('change', actorById(id))
}
</script>

<template>
  <label class="actor-switch">
    <span>当前巡检员</span>
    <select
      :value="props.modelValue"
      :disabled="disabled"
      data-testid="claim-actor-select"
      @change="onChange"
    >
      <option v-for="actor in CLAIM_ACTORS" :key="actor.id" :value="actor.id">
        {{ actor.name }}（{{ actor.role }}）
      </option>
    </select>
  </label>
</template>
