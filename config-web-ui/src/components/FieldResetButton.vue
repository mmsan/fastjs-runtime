<script setup lang="ts">
import { ref } from 'vue'
import { ElButton } from 'element-plus'
import { useConfigI18n } from '../i18n'
const { t, ui } = useConfigI18n()
defineProps<{ fieldKey: string; label: string; disabled: boolean }>()
const emit = defineEmits<{ reset: [] }>()
const dismissed = ref(false)
</script>
<template>
  <span class="field-reset-control" :data-dismissed="dismissed" @mouseenter="dismissed = false" @focusin="dismissed = false" @keydown.esc.stop.prevent="dismissed = true">
    <!-- Field adornments stay clickable without interrupting sequential input navigation. -->
    <ElButton :tabindex="-1" class="field-reset-button" text size="small" :disabled="disabled" :aria-label="ui(`${label}：恢复默认值`)" :aria-describedby="`reset-tip-${fieldKey}`" @click="emit('reset')">
      <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3.2 8a7 7 0 1 1 .3 5M3.2 3.5V8h4.5" /></svg>
    </ElButton>
    <span class="field-reset-tooltip" :id="`reset-tip-${fieldKey}`" role="tooltip">{{ t("恢复默认值") }}</span>
  </span>
</template>
