<script setup lang="ts">
import { onUnmounted, watch } from 'vue'
import { Close } from '@icon-park/vue-next'
import { lockScroll, unlockScroll } from '@/utils/scroll-lock'
import AppIcon from './AppIcon.vue'

const props = defineProps<{
  open: boolean
  title: string
  wide?: boolean
  admin?: boolean
  context?: string
}>()

const emit = defineEmits<{
  close: []
}>()

function onKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open && !document.querySelector('.app-modal')) {
    emit('close')
  }
}

watch(
  () => props.open,
  (open, previous) => {
    if (open && !previous) lockScroll()
    if (!open && previous) unlockScroll()
    if (open) document.addEventListener('keydown', onKeyDown)
    else document.removeEventListener('keydown', onKeyDown)
  },
)

onUnmounted(() => {
  if (props.open) unlockScroll()
  document.removeEventListener('keydown', onKeyDown)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="drawer">
      <div v-if="open" class="drawer">
        <div class="drawer__backdrop" @click="emit('close')" />
        <aside
          class="drawer__panel"
          :class="{ 'drawer__panel--wide': wide, 'drawer__panel--admin': admin }"
          role="dialog"
          aria-modal="true"
          :aria-label="title"
        >
          <header class="drawer__header">
            <div v-if="context" class="drawer__heading">
              <p>{{ context }}</p>
              <h2>{{ title }}</h2>
            </div>
            <h2 v-else>{{ title }}</h2>
            <div class="drawer__tools">
              <slot name="tools" />
              <button type="button" aria-label="Закрыть" @click="emit('close')">
                <AppIcon :icon="Close" size="md" />
              </button>
            </div>
          </header>
          <div class="drawer__body">
            <slot />
          </div>
          <footer v-if="$slots.footer" class="drawer__footer dialog-actions">
            <slot name="footer" />
          </footer>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<style lang="scss" scoped>
.drawer {
  position: fixed;
  inset: 0;
  z-index: 300;
}

.drawer__backdrop {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--black-100) 56%, transparent);
}

.drawer__panel {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  width: min(480px, 100%);
  background: var(--white-90);
  box-shadow: -24px 0 60px color-mix(in srgb, var(--black-100) 28%, transparent);
  transition: width 0.6s cubic-bezier(0.4, 0, 0.2, 1);

  &--wide {
    width: min(960px, 100%);
  }

  &--admin {
    width: min(540px, 100%);
    background: var(--white-100);
    border-radius: 14px 0 0 14px;
    overflow: hidden;

    --drawer-gutter: clamp(18px, 4vw, 32px);
    box-shadow: -12px 0 42px color-mix(in srgb, var(--black-100) 18%, transparent);

    .drawer__header {
      flex: none;
      align-items: flex-start;
      padding: 28px var(--drawer-gutter) 18px;

      h2 {
        min-width: 0;
        overflow-wrap: anywhere;
        font-size: clamp(24px, 3vw, 32px);
        font-weight: 700;
        line-height: 1.16;
      }
    }

    .drawer__body {
      flex: 1 1 0;
      min-height: 0;
      overscroll-behavior: contain;
      padding: 0 var(--drawer-gutter) 24px;
    }

    .drawer__footer {
      flex: none;
      justify-content: flex-end;
      flex-wrap: wrap;
      padding: 18px var(--drawer-gutter);
      padding-bottom: max(18px, env(safe-area-inset-bottom));
      border-color: var(--white-80);
    }

    .drawer__tools button {
      width: 32px;
      height: 32px;
      border: 0;
      border-radius: 8px;
      color: var(--black-70);
      cursor: pointer;

      &:hover { background: var(--white-90); }
    }
  }
}

.drawer__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 24px 24px 16px;

  h2 {
    color: var(--black-100);
    font-family: var(--font-heading);
    font-size: 28px;
    font-weight: 600;
    letter-spacing: -0.03em;
  }

}

.drawer__tools {
  display: flex;
  align-items: center;
  gap: 8px;

  button {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border: 1px solid var(--white-70);
    border-radius: 50%;
    background: var(--white-100);
    color: var(--black-90);
  }
}

.drawer__heading {
  min-width: 0;

  p {
    margin-bottom: 8px;
    color: var(--black-70);
    font-size: 13px;
    overflow-wrap: anywhere;
  }
}

.drawer__body {
  flex: 1;
  overflow: auto;
  padding: 8px 24px 24px;
}

.drawer__footer {
  display: flex;
  gap: 12px;
  padding: 16px 24px 24px;
  border-top: 1px solid var(--white-70);
  background: var(--white-100);
}

.drawer-enter-active,
.drawer-leave-active {
  transition: opacity 0.45s cubic-bezier(0.4, 0, 0.2, 1);

  .drawer__panel {
    transition:
      transform 0.5s cubic-bezier(0.4, 0, 0.2, 1),
      width 0.6s cubic-bezier(0.4, 0, 0.2, 1);
  }
}

.drawer-enter-from,
.drawer-leave-to {
  opacity: 0;

  .drawer__panel {
    transform: translateX(100%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .drawer__panel,
  .drawer-enter-active,
  .drawer-leave-active,
  .drawer-enter-active .drawer__panel,
  .drawer-leave-active .drawer__panel {
    transition: none;
  }
}
</style>
