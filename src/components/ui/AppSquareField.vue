<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

const fieldRef = ref<HTMLElement | null>(null)
const squaresRef = ref<HTMLElement | null>(null)

let frame = 0
let shiftX = 0
let shiftY = 0
let aimX = 0
let aimY = 0
let lightX = 50
let lightY = 42
let aimLightX = 50
let aimLightY = 42
let cellX = 50
let cellY = 42
let aimCellX = 50
let aimCellY = 42
let glow = 0
let aimGlow = 0
let host: HTMLElement | null = null

function paint() {
  const field = fieldRef.value
  const squares = squaresRef.value
  if (field) {
    field.style.setProperty('--glow-x', `${lightX.toFixed(2)}%`)
    field.style.setProperty('--glow-y', `${lightY.toFixed(2)}%`)
    field.style.setProperty('--glow', glow.toFixed(3))
  }
  if (squares) {
    squares.style.transform = `translate3d(${shiftX.toFixed(2)}px, ${shiftY.toFixed(2)}px, 0)`
    squares.style.setProperty('--cell-x', `${cellX.toFixed(2)}%`)
    squares.style.setProperty('--cell-y', `${cellY.toFixed(2)}%`)
  }
}

function onMove(event: PointerEvent) {
  const field = fieldRef.value
  if (!field) {
    return
  }

  const box = field.getBoundingClientRect()
  if (!box.width || !box.height) {
    return
  }

  const localX = event.clientX - box.left
  const localY = event.clientY - box.top
  const px = localX / box.width
  const py = localY / box.height

  aimX = (px - 0.5) * 56
  aimY = (py - 0.5) * 56
  aimLightX = px * 100
  aimLightY = py * 100
  aimCellX = ((localX + 72) / (box.width + 144)) * 100
  aimCellY = ((localY + 72) / (box.height + 144)) * 100
  aimGlow = 1
  wake()
}

function onLeave() {
  aimX = 0
  aimY = 0
  aimLightX = 50
  aimLightY = 42
  aimCellX = 50
  aimCellY = 42
  aimGlow = 0
  wake()
}

function follow() {
  const ease = 0.045
  shiftX += (aimX - shiftX) * ease
  shiftY += (aimY - shiftY) * ease
  lightX += (aimLightX - lightX) * ease
  lightY += (aimLightY - lightY) * ease
  cellX += (aimCellX - cellX) * ease
  cellY += (aimCellY - cellY) * ease
  glow += (aimGlow - glow) * ease
  paint()

  const settled =
    Math.abs(aimX - shiftX) < 0.08 &&
    Math.abs(aimY - shiftY) < 0.08 &&
    Math.abs(aimLightX - lightX) < 0.08 &&
    Math.abs(aimLightY - lightY) < 0.08 &&
    Math.abs(aimGlow - glow) < 0.01

  if (settled) {
    frame = 0
    return
  }

  frame = window.requestAnimationFrame(follow)
}

function wake() {
  if (frame || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return
  }
  frame = window.requestAnimationFrame(follow)
}

onMounted(() => {
  host = fieldRef.value?.parentElement ?? null
  host?.addEventListener('pointermove', onMove)
  host?.addEventListener('pointerleave', onLeave)
})

onUnmounted(() => {
  host?.removeEventListener('pointermove', onMove)
  host?.removeEventListener('pointerleave', onLeave)
  window.cancelAnimationFrame(frame)
})
</script>

<template>
  <div ref="fieldRef" class="field" aria-hidden="true">
    <div ref="squaresRef" class="field__squares" />
    <div class="field__wash" />
  </div>
</template>

<style lang="scss" scoped>
.field {
  position: absolute;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
}

.field__squares {
  position: absolute;
  top: -72px;
  left: -72px;
  width: calc(100% + 144px);
  height: calc(100% + 144px);
  background-image:
    linear-gradient(color-mix(in srgb, var(--white-100) 16%, transparent) 1px, transparent 1px),
    linear-gradient(90deg, color-mix(in srgb, var(--white-100) 16%, transparent) 1px, transparent 1px);
  background-size: 72px 72px;
  will-change: transform;

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(color-mix(in srgb, var(--violet-light) 70%, transparent) 1px, transparent 1px),
      linear-gradient(90deg, color-mix(in srgb, var(--violet-light) 70%, transparent) 1px, transparent 1px);
    background-size: 72px 72px;
    opacity: var(--glow, 0);
    -webkit-mask-image: radial-gradient(
      circle 240px at var(--cell-x, 50%) var(--cell-y, 42%),
      #000 0%,
      transparent 72%
    );
    mask-image: radial-gradient(
      circle 240px at var(--cell-x, 50%) var(--cell-y, 42%),
      #000 0%,
      transparent 72%
    );
  }
}

.field__wash {
  position: absolute;
  inset: 0;
  background: radial-gradient(
    circle 340px at var(--glow-x, 50%) var(--glow-y, 42%),
    color-mix(in srgb, var(--violet) 34%, transparent),
    transparent 70%
  );
  opacity: var(--glow, 0);
}
</style>
