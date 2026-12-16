<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink, RouterView, useRouter } from 'vue-router'
import {
  Agreement,
  BuildingOne,
  IdCard,
  Logout,
  Peoples,
  Permissions,
  Cube,
  Setting,
  Ticket,
  User,
} from '@icon-park/vue-next'
import { cabinetFor } from '@/cabinet'
import AppBrand from '@/components/ui/AppBrand.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import AppSquareField from '@/components/ui/AppSquareField.vue'
import { currentUser, logout } from '@/session'

const router = useRouter()
const accountOpen = ref(false)
const accountRef = ref<HTMLElement | null>(null)

const adminLinks = [
  { name: 'organizations', label: 'Организации', icon: BuildingOne },
  { name: 'tariffs', label: 'Тарифы', icon: Ticket },
  { name: 'licenses', label: 'Лицензии', icon: Agreement },
  { name: 'models', label: 'ИИ-модели', icon: Cube },
]

const organizationLinks = [
  { name: 'organization', label: 'Организация', icon: BuildingOne },
  { name: 'employees', label: 'Сотрудники', icon: Peoples },
  { name: 'roles', label: 'Роли и права', icon: Permissions },
  { name: 'organization-plan', label: 'Тариф и модель', icon: Ticket },
]

const user = computed(() => currentUser.value)
const links = computed(() => {
  const cabinet = cabinetFor(user.value?.roles)
  if (cabinet === 'admin') return adminLinks
  if (cabinet === 'organization') return organizationLinks
  return []
})
const roleLabel = computed(() => user.value?.roles.join(', ') || '')

function closeAccount() {
  accountOpen.value = false
}

function onPointerDown(event: PointerEvent) {
  if (!accountRef.value?.contains(event.target as Node)) {
    accountOpen.value = false
  }
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    accountOpen.value = false
  }
}

async function signOut() {
  accountOpen.value = false
  await logout()
}

watch(currentUser, (next) => {
  if (!next) {
    router.replace({ name: 'login' })
  }
})

onMounted(() => {
  document.addEventListener('pointerdown', onPointerDown)
  document.addEventListener('keydown', onKeyDown)
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', onPointerDown)
  document.removeEventListener('keydown', onKeyDown)
})
</script>

<template>
  <div class="shell">
    <header class="shell__header">
      <AppBrand to="/" />
      <div ref="accountRef" class="account">
        <button
          class="account__trigger"
          type="button"
          aria-haspopup="menu"
          :aria-expanded="accountOpen"
          aria-label="Меню учётной записи"
          @click="accountOpen = !accountOpen"
        >
          <AppIcon :icon="User" size="md" />
        </button>
        <div v-if="accountOpen" class="account__menu" role="menu">
          <p class="account__name">{{ user?.fullName }}</p>
          <p class="account__org">{{ roleLabel || user?.organizationName }}</p>
          <RouterLink :to="{ name: 'account' }" role="menuitem" @click="closeAccount">
            <AppIcon :icon="IdCard" size="sm" />
            Личный кабинет
          </RouterLink>
          <RouterLink :to="{ name: 'settings' }" role="menuitem" @click="closeAccount">
            <AppIcon :icon="Setting" size="sm" />
            Настройки
          </RouterLink>
          <button type="button" role="menuitem" @click="signOut">
            <AppIcon :icon="Logout" size="sm" />
            Выйти
          </button>
        </div>
      </div>
    </header>

    <div class="shell__body">
      <nav class="nav" aria-label="Разделы кабинета">
        <RouterLink
          v-for="item in links"
          :key="item.name"
          class="nav__link"
          :to="{ name: item.name }"
        >
          <AppIcon :icon="item.icon" size="md" />
          {{ item.label }}
        </RouterLink>
      </nav>

      <main class="shell__main">
        <AppSquareField />
        <div class="shell__stage">
          <RouterView />
        </div>
      </main>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.shell {
  display: grid;
  grid-template-rows: 72px minmax(0, 1fr);
  min-height: 100vh;
  background: var(--black-100);
  color: var(--white-100);
}

.shell__header {
  position: relative;
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 28px;
  border-bottom: 1px solid var(--black-80);
  background: var(--black-100);
}

.shell__body {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  min-height: 0;
}

.shell__main {
  position: relative;
  min-height: 0;
  overflow: auto;
  background: var(--black-100);
}

.shell__stage {
  position: relative;
  z-index: 1;
  padding: 40px 48px 56px;
}

.account {
  position: relative;
}

.account__trigger {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: 1px solid var(--black-80);
  border-radius: 50%;
  background: var(--black-90);
  color: var(--white-100);

  &[aria-expanded='true'] {
    border-color: var(--violet);
    color: var(--violet-light);
  }
}

.account__menu {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  display: grid;
  width: 248px;
  padding: 8px;
  border: 1px solid var(--black-80);
  border-radius: var(--radius-lg);
  background: var(--black-90);
  box-shadow: 0 18px 40px color-mix(in srgb, var(--black-100) 45%, transparent);

  a,
  button {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 10px 12px;
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--white-100);
    font-size: 14px;
    line-height: 20px;
    text-align: left;
    text-decoration: none;

    &:hover {
      background: color-mix(in srgb, var(--violet) 22%, transparent);
    }
  }

  button {
    color: var(--red);
  }
}

.account__name,
.account__org {
  padding: 8px 12px 0;
}

.account__name {
  color: var(--white-100);
  font-family: var(--font-heading);
  font-size: 14px;
  font-weight: 600;
}

.account__org {
  margin-bottom: 8px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--black-80);
  color: var(--white-60);
  font-size: 13px;
}

.nav {
  display: grid;
  align-content: start;
  gap: 4px;
  overflow: auto;
  padding: 20px 12px;
  border-right: 1px solid var(--black-80);
  background: var(--black-90);
}

.nav__link {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  color: var(--white-100);
  font-family: var(--font-heading);
  font-size: 15px;
  font-weight: 600;
  line-height: 20px;
  text-decoration: none;

  &:hover {
    background: color-mix(in srgb, var(--white-100) 6%, transparent);
  }

  &.router-link-exact-active {
    background: color-mix(in srgb, var(--violet) 28%, transparent);
  }
}

@media (max-width: 980px) {
  .shell__body {
    grid-template-columns: 1fr;
    grid-template-rows: auto minmax(0, 1fr);
  }

  .nav {
    border-right: 0;
    border-bottom: 1px solid var(--black-80);
  }

  .shell__stage {
    padding: 28px 20px 40px;
  }
}

</style>
