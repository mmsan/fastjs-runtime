<script setup lang="ts">
defineProps<{ title?: string; description?: string; urgent?: boolean }>()
</script>

<template>
  <div class="connection-notice" :class="{ 'is-visible': !!title }">
    <div role="status" aria-atomic="true">
      <template v-if="title && !urgent"><strong>{{ title }}</strong><p v-if="description">{{ description }}</p></template>
    </div>
    <div role="alert" aria-atomic="true">
      <template v-if="title && urgent"><strong>{{ title }}</strong><p v-if="description">{{ description }}</p></template>
    </div>
    <div v-if="title && $slots.action" class="connection-notice-action"><slot name="action" /></div>
  </div>
</template>

<style scoped>
.connection-notice { position:absolute; z-index:2; inset-block-start:calc(100% + 4px); inset-inline-end:8px; max-inline-size:min(360px,calc(100% - 16px)); pointer-events:none; }
.is-visible { padding:8px 12px; border:1px solid var(--border); border-radius:6px; background:var(--surface); color:var(--text); box-shadow:0 2px 10px #0002; overflow-wrap:anywhere; font-size:12px; line-height:1.45; }
.connection-notice p { margin:2px 0 0; }
.connection-notice-action { margin-block-start:6px; inline-size:fit-content; max-inline-size:100%; pointer-events:auto; }
.connection-notice-action :deep(.el-button) { max-inline-size:100%; height:auto; min-height:24px; white-space:normal; }
.connection-notice-action :deep(.el-button span) { overflow-wrap:anywhere; }
</style>
