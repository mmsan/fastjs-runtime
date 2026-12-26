<script setup lang="ts">
import { computed } from 'vue'
import { ElAvatar, ElIcon } from 'element-plus'
import { builtIns } from './icons'
import { Box } from '@element-plus/icons-vue'
import type { CustomIcon } from './model'
const props = withDefaults(defineProps<{ code: string; color: string; images: Map<string, CustomIcon>; size?: number }>(), {
  size: 39,
})
const image = computed(() => props.images.get(props.code))
const tint = computed(() => (/^#[\da-f]{6}$/i.test(props.color) ? props.color : '#b56327'))
</script>
<template>
  <ElAvatar shape="square" class="mark" :size="size" :style="{ background: image ? '#f3f4f5' : tint + '1a', color: tint }">
    <img v-if="image" :src="image.src" :alt="image.name" />
    <ElIcon v-else :size="Math.round(size * 0.56)"><component :is="builtIns.get(code) || Box" /></ElIcon>
  </ElAvatar>
</template>
<style scoped>
.mark img {
  object-fit: contain;
}
</style>
