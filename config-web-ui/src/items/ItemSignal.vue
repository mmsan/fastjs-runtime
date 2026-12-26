<script setup lang="ts">
import { ElIcon } from 'element-plus'
import { RefreshRight, CircleCheckFilled } from '@element-plus/icons-vue'
defineProps<{ state: 'ready' | 'on' | 'done' | 'offline'; label: string }>()
</script>
<template>
  <span class="signal" :class="'signal-' + state" role="img" :aria-label="label">
    <i v-if="state === 'on'" aria-hidden="true"></i>
    <el-icon v-else-if="state === 'offline'" :size="19">
      <svg
        class="cloud-off"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.85"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path
          fill="none"
          d="M5.6 8.1A5.6 5.6 0 0 0 7.4 19H16M8.7 5.3C12.5 2.4 18.3 5.1 18.5 10.1A4.5 4.5 0 0 1 20.3 18.3M2.8 2.8L21.2 21.2"
        />
      </svg>
    </el-icon>
    <el-icon v-else :size="state === 'done' ? 20 : 17"
      ><component :is="state === 'done' ? CircleCheckFilled : RefreshRight"
    /></el-icon>
  </span>
</template>
