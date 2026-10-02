<script setup lang="ts">
import { DEFAULT_ICON_CONFIGS, IconProvider } from '@icon-park/vue-next'
import { RouterView } from 'vue-router'

IconProvider({
  ...DEFAULT_ICON_CONFIGS,
  theme: 'outline',
  colors: {
    outline: {
      fill: 'currentColor',
      background: 'transparent',
    },
    filled: {
      fill: 'currentColor',
      background: '#FFFFFF',
    },
    twoTone: {
      fill: '#0A0E15',
      twoTone: '#7300FF',
    },
    multiColor: {
      outStrokeColor: '#0A0E15',
      outFillColor: '#7300FF',
      innerStrokeColor: '#FFFFFF',
      innerFillColor: '#A66EFB',
    },
  },
})
</script>

<template>
  <RouterView />
</template>
