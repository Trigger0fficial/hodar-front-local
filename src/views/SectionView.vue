<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { cabinetFor } from '@/cabinet'
import { currentUser } from '@/session'

const route = useRoute()
const organizationHome = computed(
  () => route.name === 'home' && cabinetFor(currentUser.value?.roles) === 'organization',
)
const title = computed(() =>
  organizationHome.value ? 'Основное' : String(route.meta.title ?? ''),
)
const lede = computed(() =>
  organizationHome.value
    ? 'Заведения, сотрудники, роли и нарушения организации.'
    : String(route.meta.lede ?? ''),
)
const kicker = computed(() =>
  organizationHome.value ? 'Организация' : String(route.meta.kicker ?? 'Кабинет'),
)
const profile = computed(() => (route.name === 'account' ? currentUser.value : null))
const roles = computed(() => currentUser.value?.roles ?? [])
</script>

<template>
  <section class="section">
    <p class="section__kicker">{{ kicker }}</p>
    <h1>{{ title }}</h1>
    <p class="section__lede">{{ lede }}</p>
    <p v-if="route.name === 'home' && roles.length" class="section__roles">
      Роль: {{ roles.join(', ') }}
    </p>

    <dl v-if="profile" class="section__profile">
      <div>
        <dt>Имя</dt>
        <dd>{{ profile.fullName }}</dd>
      </div>
      <div>
        <dt>Почта</dt>
        <dd>{{ profile.email }}</dd>
      </div>
      <div>
        <dt>Организация</dt>
        <dd>{{ profile.organizationName }}</dd>
      </div>
      <div>
        <dt>Роль</dt>
        <dd>{{ profile.roles.join(', ') || 'Не указана' }}</dd>
      </div>
    </dl>
  </section>
</template>

<style lang="scss" scoped>
.section {
  max-width: 680px;

  h1 {
    font-family: var(--font-heading);
    font-size: 40px;
    font-weight: 600;
    line-height: 1.05;
    letter-spacing: -0.03em;
  }
}

.section__kicker {
  margin-bottom: 12px;
  color: var(--violet-light);
  font-family: var(--font-heading);
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.section__lede {
  max-width: 42ch;
  margin-top: 16px;
  color: var(--white-60);
  font-size: 16px;
  line-height: 24px;
}

.section__roles {
  margin-top: 18px;
  color: var(--violet-light);
  font-family: var(--font-heading);
  font-size: 14px;
  font-weight: 600;
}

.section__profile {
  display: grid;
  gap: 12px;
  max-width: 420px;
  margin-top: 28px;

  div {
    padding: 14px 16px;
    border: 1px solid var(--black-80);
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--black-90) 88%, transparent);
  }

  dt {
    color: var(--white-60);
    font-family: var(--font-heading);
    font-size: 13px;
    font-weight: 600;
  }

  dd {
    margin: 4px 0 0;
    color: var(--white-100);
    font-size: 16px;
  }
}
</style>
