<script setup lang="ts">
defineProps<{ label: string }>()
</script>
<template>
  <div class="fg-startup" role="status" :aria-label="label" data-test="startup-loading">
    <span class="fg-startup-ring" aria-hidden="true"></span>
  </div>
</template>
