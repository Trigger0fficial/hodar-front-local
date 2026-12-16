<script setup lang="ts">
import { computed, ref } from 'vue'
import { Right, Robot, Ticket } from '@icon-park/vue-next'
import AppDrawer from '@/components/ui/AppDrawer.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import AppSwitch from '@/components/ui/AppSwitch.vue'
import { currentUser } from '@/session'

type Panel = 'license' | 'plan' | 'model' | 'checks'

const sample = ref<'empty' | 'ready'>('ready')
const panel = ref<Panel | null>(null)

const mock = {
  licenseNumber: 'HODAR-EXAMPLE-4F2A-9C10',
  issuerServiceRef: 'ORG-SVC-LIC-2026-000418',
  status: 'issued',
  isActive: true,
  issuedAt: '2026-10-01T09:00:00.000Z',
  startsAt: '2026-10-01T00:00:00.000Z',
  expiresAt: '2027-04-01T00:00:00.000Z',
  revokedAt: null as string | null,
  plan: {
    name: 'Зал',
    description: 'До трёх заведений, контроль зала и кухни.',
    price: 24000,
    currency: 'RUB',
    durationDays: 182,
    isActive: true,
    maxCameras: 24,
    maxVenues: 3,
    maxEmployeesPerVenue: 40,
    videoRetentionDays: 30,
  },
  usage: {
    venues: 2,
    employees: 26,
  },
  model: {
    externalModelId: 'hodar-vision-hall',
    name: 'Hodar Vision',
    purpose: 'Контроль нарушений в зале',
    architecture: 'video',
    status: 'active',
    description: 'Подход к столу, посуда, напитки, телефон и еда на смене.',
    syncedAt: '2026-09-28T12:00:00.000Z',
  },
}

const checks = ref([
  { id: 'approach', title: 'Контроль времени подхода сотрудников к столу, за которым сидят гости.', on: true },
  { id: 'dishes', title: 'Контроль уборки грязной посуды.', on: true },
  { id: 'drinks', title: 'Контроль постоянного наличия напитков на столе.', on: true },
  { id: 'phones', title: 'Использование сотрудниками телефонов на рабочем месте.', on: true },
  { id: 'food', title: 'Контроль употребления ресторанной еды на рабочем месте и в различных зонах ресторана.', on: true },
])

const enabledCount = computed(() => checks.value.filter((item) => item.on).length)

function plural(count: number, one: string, few: string, many: string) {
  const mod10 = count % 10
  const mod100 = count % 100
  const word = mod10 === 1 && mod100 !== 11 ? one : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? few : many
  return `${count} ${word}`
}

function money(price: number, currency: string) {
  try {
    return new Intl.NumberFormat('ru-RU', { style: 'currency', currency, maximumFractionDigits: 0 }).format(price)
  } catch {
    return `${new Intl.NumberFormat('ru-RU').format(price)} ${currency}`
  }
}

function dayLabel(value: string) {
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })
    .format(new Date(value))
    .replace(' г.', '')
}

function yesNo(value: boolean) {
  return value ? 'да' : 'нет'
}

const daysLeft = computed(() => {
  const end = Date.parse(mock.expiresAt)
  if (!Number.isFinite(end) || end <= Date.now()) return 0
  return Math.ceil((end - Date.now()) / 86_400_000)
})

const termShare = computed(() => {
  if (!mock.plan.durationDays) return 0
  return Math.min(100, Math.round((daysLeft.value / mock.plan.durationDays) * 100))
})

const termTone = computed(() => {
  if (daysLeft.value <= 0) return 'out'
  if (termShare.value < 20) return 'low'
  return 'ok'
})

function share(used: number, limit: number) {
  if (limit <= 0) return 0
  return used / limit
}

const fillPercent = computed(() => {
  const parts = [share(mock.usage.venues, mock.plan.maxVenues), share(mock.usage.employees, mock.plan.maxEmployeesPerVenue)]
  return Math.round((parts.reduce((sum, part) => sum + part, 0) / parts.length) * 100)
})

const fillTone = computed(() => {
  if (fillPercent.value >= 100) return 'out'
  if (fillPercent.value >= 80) return 'low'
  return 'ok'
})

const caps = computed(() => [
  { label: 'Заведения', value: `${mock.usage.venues} из ${mock.plan.maxVenues}` },
  { label: 'Сотрудники', value: `${mock.usage.employees} из ${mock.plan.maxEmployeesPerVenue}` },
  { label: 'Камеры', value: String(mock.plan.maxCameras) },
  { label: 'Видео, дни', value: String(mock.plan.videoRetentionDays) },
])

const licenseRows = computed(() => [
  { label: 'Номер', value: mock.licenseNumber, field: 'licenseNumber' },
  { label: 'Статус', value: 'issued · действует', field: 'status' },
  { label: 'Активна', value: yesNo(mock.isActive), field: 'isActive' },
  { label: 'Выдана', value: dayLabel(mock.issuedAt), field: 'issuedAt' },
  { label: 'Начало', value: dayLabel(mock.startsAt), field: 'startsAt' },
  { label: 'Окончание', value: dayLabel(mock.expiresAt), field: 'expiresAt' },
  { label: 'Отзыв', value: mock.revokedAt ? dayLabel(mock.revokedAt) : 'пусто', field: 'revokedAt' },
  { label: 'Внешняя ссылка', value: mock.issuerServiceRef, field: 'issuerServiceRef' },
])

const planRows = computed(() => [
  { label: 'Название', value: mock.plan.name, field: 'name' },
  { label: 'Описание', value: mock.plan.description, field: 'description' },
  { label: 'Цена', value: String(mock.plan.price), field: 'price' },
  { label: 'Валюта', value: mock.plan.currency, field: 'currency' },
  { label: 'Срок, дни', value: String(mock.plan.durationDays), field: 'durationDays' },
  { label: 'Тариф активен', value: yesNo(mock.plan.isActive), field: 'isActive' },
  { label: 'Камеры', value: String(mock.plan.maxCameras), field: 'maxCameras' },
  { label: 'Заведения', value: String(mock.plan.maxVenues), field: 'maxVenues' },
  { label: 'Сотрудники в заведении', value: String(mock.plan.maxEmployeesPerVenue), field: 'maxEmployeesPerVenue' },
  { label: 'Хранение видео, дни', value: String(mock.plan.videoRetentionDays), field: 'videoRetentionDays' },
  { label: 'Заведений сейчас', value: String(mock.usage.venues), field: 'usage.venues' },
  { label: 'Сотрудников сейчас', value: String(mock.usage.employees), field: 'usage.employees' },
])

const modelRows = computed(() => [
  { label: 'Внешний код', value: mock.model.externalModelId, field: 'externalModelId' },
  { label: 'Название', value: mock.model.name, field: 'name' },
  { label: 'Назначение', value: mock.model.purpose, field: 'purpose' },
  { label: 'Тип', value: mock.model.architecture, field: 'architecture' },
  { label: 'Статус', value: mock.model.status, field: 'status' },
  { label: 'Описание', value: mock.model.description, field: 'description' },
  { label: 'Синхронизация', value: dayLabel(mock.model.syncedAt), field: 'syncedAt' },
])

const drawerTitle = computed(() => {
  if (panel.value === 'license') return 'Лицензия'
  if (panel.value === 'plan') return 'Тариф'
  if (panel.value === 'model') return 'Модель'
  if (panel.value === 'checks') return 'Нарушения'
  return ''
})
</script>

<template>
  <section class="catalog">
    <header class="catalog__header">
      <div>
        <p class="catalog__kicker">{{ currentUser?.organizationName || 'Организация' }}</p>
        <h1>Тариф и модель</h1>
      </div>
    </header>

    <div class="sample-row">
      <button type="button" class="sample-pill" :data-on="sample === 'empty'" @click="sample = 'empty'">
        <strong>Нет тарифа</strong>
        <span>Пример</span>
      </button>
      <button type="button" class="sample-pill" :data-on="sample === 'ready'" @click="sample = 'ready'">
        <strong>Есть тариф</strong>
        <span>Пример</span>
      </button>
    </div>
    <p class="sample-note">Пример. На плашке — сводка. Полные поля таблиц открываются сбоку.</p>

    <div v-if="sample === 'empty'" class="plan">
      <div class="stage">
        <div class="identity">
          <span class="plan__mark">
            <AppIcon :icon="Ticket" size="lg" />
          </span>
          <h2>Лицензии нет</h2>
          <p class="identity__lead">Тариф организации не назначен.</p>
        </div>
        <div class="meters meters--empty">
          <p>Ответ сервера</p>
          <strong>license: null</strong>
        </div>
      </div>
    </div>

    <article v-else class="plan">
      <div class="stage">
        <div class="identity">
          <header class="identity__top">
            <p>Тариф · пример</p>
            <strong class="plan__state" data-state="issued">Действует</strong>
          </header>
          <h2>{{ mock.plan.name }}</h2>
          <p class="identity__lead">{{ mock.plan.description }}</p>
          <div class="identity__price">
            <strong>{{ money(mock.plan.price, mock.plan.currency) }}</strong>
            <span>за {{ plural(mock.plan.durationDays, 'день', 'дня', 'дней') }}</span>
            <em>price · currency · durationDays</em>
          </div>
        </div>

        <div class="meters">
          <div class="term" data-kind="time" :data-tone="termTone">
            <div class="term__meta">
              <span>Осталось</span>
              <strong>{{ plural(daysLeft, 'день', 'дня', 'дней') }}</strong>
            </div>
            <div class="term__track" data-kind="time" :data-tone="termTone">
              <span :style="{ width: `${termShare}%` }" />
            </div>
            <small>{{ dayLabel(mock.startsAt) }} — {{ dayLabel(mock.expiresAt) }}</small>
          </div>

          <div class="term" data-kind="fill" :data-tone="fillTone">
            <div class="term__meta">
              <span>Заполненность</span>
              <strong>{{ fillPercent }}%</strong>
            </div>
            <div class="term__track" data-kind="fill" :data-tone="fillTone">
              <span :style="{ width: `${Math.min(fillPercent, 100)}%` }" />
            </div>
            <small>Среднее доли заведений и доли сотрудников</small>
          </div>

          <ul class="caps">
            <li v-for="cap in caps" :key="cap.label">
              <span>{{ cap.label }}</span>
              <strong>{{ cap.value }}</strong>
            </li>
          </ul>
        </div>
      </div>

      <button type="button" class="plan__model" @click="panel = 'model'">
        <AppIcon :icon="Robot" size="md" />
        <span>
          <strong>{{ mock.model.name }}</strong>
          <small>{{ mock.model.purpose }}</small>
        </span>
        <em>{{ mock.model.status }}</em>
        <AppIcon :icon="Right" size="sm" />
      </button>

      <div class="plan__links">
        <button type="button" @click="panel = 'license'">
          <span>Лицензия</span>
          <em>license</em>
          <AppIcon :icon="Right" size="sm" />
        </button>
        <button type="button" @click="panel = 'plan'">
          <span>Состав тарифа</span>
          <em>license_plan</em>
          <AppIcon :icon="Right" size="sm" />
        </button>
        <button type="button" @click="panel = 'checks'">
          <span>Нарушения</span>
          <em>{{ enabledCount }} из {{ checks.length }}</em>
          <AppIcon :icon="Right" size="sm" />
        </button>
      </div>
    </article>

    <AppDrawer :open="panel !== null" :title="drawerTitle" @close="panel = null">
      <template v-if="panel === 'license'">
        <p class="drawer-lead">Таблица <em>license</em>. Дни считаются на экране из <em>expiresAt</em>.</p>
        <div class="term term--sheet">
          <div class="term__meta">
            <span>Осталось</span>
            <strong>{{ plural(daysLeft, 'день', 'дня', 'дней') }}</strong>
          </div>
          <div class="term__track" :data-tone="termTone">
            <span :style="{ width: `${termShare}%` }" />
          </div>
          <small>{{ dayLabel(mock.startsAt) }} — {{ dayLabel(mock.expiresAt) }} · expiresAt</small>
        </div>
        <dl class="spec">
          <div v-for="row in licenseRows" :key="row.field">
            <dt>{{ row.label }} <em>{{ row.field }}</em></dt>
            <dd>{{ row.value }}</dd>
          </div>
        </dl>
      </template>

      <template v-else-if="panel === 'plan'">
        <p class="drawer-lead">Таблица <em>license_plan</em> и текущее заполнение <em>usage</em>. Процент на плашке фронт считает сам: среднее из <em>usage.venues / maxVenues</em> и <em>usage.employees / maxEmployeesPerVenue</em>.</p>
        <div class="term term--sheet">
          <div class="term__meta">
            <span>Заполненность</span>
            <strong>{{ fillPercent }}%</strong>
          </div>
          <div class="term__track" data-kind="fill" :data-tone="fillTone">
            <span :style="{ width: `${Math.min(fillPercent, 100)}%` }" />
          </div>
          <small>{{ mock.usage.venues }} из {{ mock.plan.maxVenues }} заведений · {{ mock.usage.employees }} из {{ mock.plan.maxEmployeesPerVenue }} сотрудников</small>
        </div>
        <div class="sheet-price">
          <strong>{{ money(mock.plan.price, mock.plan.currency) }}</strong>
          <span>{{ mock.plan.name }}</span>
        </div>
        <dl class="spec">
          <div v-for="row in planRows" :key="row.field">
            <dt>{{ row.label }} <em>{{ row.field }}</em></dt>
            <dd>{{ row.value }}</dd>
          </div>
        </dl>
      </template>

      <template v-else-if="panel === 'model'">
        <p class="drawer-lead">Таблица <em>model_catalog_item</em>. Связь с тарифом — <em>license_plan_model</em>, поля <em>licensePlanId</em> и <em>modelCatalogItemId</em>.</p>
        <div class="sheet-model">
          <AppIcon :icon="Robot" size="lg" />
          <div>
            <strong>{{ mock.model.name }}</strong>
            <span>{{ mock.model.externalModelId }}</span>
          </div>
        </div>
        <dl class="spec">
          <div v-for="row in modelRows" :key="row.field">
            <dt>{{ row.label }} <em>{{ row.field }}</em></dt>
            <dd>{{ row.value }}</dd>
          </div>
        </dl>
      </template>

      <template v-else-if="panel === 'checks'">
        <p class="drawer-lead">Пример. Список можно выключить здесь. На сервер это не уходит: такой настройки у модели пока нет.</p>
        <div class="checks">
          <AppSwitch v-for="item in checks" :key="item.id" v-model="item.on" :name="item.id" :label="item.title" />
        </div>
      </template>
    </AppDrawer>
  </section>
</template>

<style lang="scss" scoped>
.sample-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 12px;
}

.sample-pill {
  display: flex;
  align-items: baseline;
  gap: 12px;
  padding: 12px 16px;
  border: 1px solid var(--black-80);
  border-radius: var(--radius-lg);
  background: transparent;
  color: var(--white-100);
  font: inherit;
  cursor: pointer;

  strong {
    font-family: var(--font-heading);
    font-size: 16px;
    font-weight: 600;
  }

  span {
    color: var(--white-60);
    font-family: var(--font-heading);
    font-size: 13px;
    font-weight: 600;
  }

  &[data-on='true'] {
    border-color: var(--white-100);
    background: var(--white-100);
    color: var(--black-100);

    span {
      color: var(--black-60);
    }
  }
}

.sample-note {
  max-width: 62ch;
  margin: 0 0 20px;
  color: var(--white-60);
  font-size: 14px;
  line-height: 20px;
}

.plan {
  width: 100%;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--black-80);
  border-radius: var(--radius-xl);
  background: var(--white-100);
  color: var(--black-100);
}

.stage {
  display: grid;
  grid-template-columns: minmax(280px, 0.86fr) minmax(0, 1.14fr);
  gap: 0;
}

.identity {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 100%;
  padding: 32px;
  background: var(--white-100);
  color: var(--black-100);

  h2 {
    margin: 0;
    font-family: var(--font-heading);
    font-size: 40px;
    font-weight: 600;
    letter-spacing: -0.03em;
    line-height: 1.05;
  }
}

.identity__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;

  p {
    margin: 0;
    color: var(--black-60);
    font-family: var(--font-heading);
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }
}

.identity__lead {
  margin: 0;
  color: var(--black-60);
  font-size: 15px;
  line-height: 22px;
}

.identity__price {
  margin-top: auto;
  padding-top: 24px;

  strong {
    display: block;
    font-family: var(--font-heading);
    font-size: 36px;
    font-weight: 600;
    letter-spacing: -0.03em;
    line-height: 1.05;
  }

  span {
    display: block;
    margin-top: 6px;
    color: var(--black-60);
    font-size: 15px;
  }

  em {
    display: block;
    margin-top: 4px;
    color: var(--black-60);
    font-size: 12px;
    font-style: normal;
  }
}

.plan__mark {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border: 1px solid var(--white-70);
  border-radius: 50%;
  background: var(--white-100);
  color: var(--violet);
}

.plan__state {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border: 1px solid var(--green);
  border-radius: 999px;
  background: var(--white-100);
  color: var(--green);
  font-family: var(--font-heading);
  font-size: 13px;
  font-weight: 600;
}

.meters {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 20px;
  padding: 32px;
  border-left: 1px solid var(--white-70);
  background: var(--white-100);
}

.stage:has(.meters--empty) .identity {
  justify-content: center;
}

.meters--empty {
  justify-content: center;
  gap: 8px;

  p {
    margin: 0;
    color: var(--black-60);
    font-family: var(--font-heading);
    font-size: 13px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  strong {
    color: var(--black-100);
    font-family: var(--font-heading);
    font-size: 32px;
    font-weight: 600;
    letter-spacing: -0.03em;
  }
}

.term__meta {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;

  span {
    color: var(--black-60);
    font-size: 13px;
  }

  strong {
    font-family: var(--font-heading);
    font-size: 16px;
    font-weight: 600;
  }
}

.term[data-kind='time'] .term__meta strong {
  color: var(--green);
}

.term[data-kind='fill'] .term__meta strong {
  color: var(--blue);
}

.term[data-tone='low'] .term__meta strong {
  color: var(--orange);
}

.term[data-tone='out'] .term__meta strong {
  color: var(--red);
}

.term__track {
  height: 8px;
  margin-top: 8px;
  border-radius: 999px;
  background: var(--white-70);
  overflow: hidden;

  span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--green);
  }

  &[data-kind='fill'] span {
    background: var(--blue);
  }

  &[data-tone='low'] span {
    background: var(--orange);
  }

  &[data-tone='out'] span {
    background: var(--red);
  }
}

.term small,
.term--sheet small {
  display: block;
  margin-top: 8px;
  color: var(--black-60);
  font-size: 12px;
}

.term--sheet {
  margin-bottom: 20px;
  padding: 16px;
  border-radius: var(--radius-lg);
  background: var(--white-100);
}

.caps {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    padding: 12px;
    border: 1px solid var(--white-70);
    border-radius: var(--radius-md);
    background: var(--white-100);
  }

  span {
    display: block;
    color: var(--black-60);
    font-size: 12px;
    line-height: 16px;
  }

  strong {
    display: block;
    margin-top: 4px;
    font-family: var(--font-heading);
    font-size: 20px;
    font-weight: 600;
    letter-spacing: -0.03em;
  }
}

.plan__model,
.plan__links button {
  display: grid;
  align-items: center;
  width: 100%;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.plan__model {
  grid-template-columns: 24px minmax(0, 1fr) auto 16px;
  gap: 12px;
  margin: 0;
  padding: 16px 32px 2px;
  border-top: 1px solid var(--white-70);
  color: var(--black-90);

  span {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  strong {
    color: var(--black-100);
    font-family: var(--font-heading);
    font-size: 15px;
    font-weight: 600;
  }

  small,
  em {
    color: var(--black-60);
    font-size: 13px;
    font-style: normal;
  }
}

.plan__links {
  display: grid;
  margin-top: 0;
  padding: 0 32px 8px;

  button {
    grid-template-columns: minmax(0, 1fr) auto 16px;
    gap: 12px;
    padding: 14px 0;
    border-top: 1px solid var(--white-70);

    span {
      font-family: var(--font-heading);
      font-size: 15px;
      font-weight: 600;
    }

    em {
      color: var(--black-60);
      font-size: 13px;
      font-style: normal;
    }
  }

  button:hover span {
    color: var(--violet);
  }
}

.plan__model:hover strong {
  color: var(--violet);
}

.drawer-lead {
  margin: 0 0 16px;
  color: var(--black-60);
  font-size: 14px;
  line-height: 20px;

  em {
    color: var(--black-90);
    font-style: normal;
    font-family: var(--font-heading);
    font-weight: 600;
  }
}

.sheet-price,
.sheet-model {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  padding: 16px;
  border-radius: var(--radius-lg);
  background: var(--white-100);
}

.sheet-price {
  align-items: baseline;
  justify-content: space-between;

  strong {
    font-family: var(--font-heading);
    font-size: 28px;
    font-weight: 600;
    letter-spacing: -0.03em;
  }

  span {
    color: var(--black-60);
    font-family: var(--font-heading);
    font-weight: 600;
  }
}

.sheet-model {
  color: var(--violet);

  div {
    display: grid;
    gap: 2px;
  }

  strong {
    color: var(--black-100);
    font-family: var(--font-heading);
    font-size: 18px;
    font-weight: 600;
  }

  span {
    color: var(--black-60);
    font-size: 13px;
  }
}

.spec {
  display: grid;
  margin: 0;
  padding: 4px 16px;
  border-radius: var(--radius-lg);
  background: var(--white-100);

  div {
    display: grid;
    gap: 4px;
    padding: 12px 0;
    border-top: 1px solid var(--white-80);

    &:first-child {
      border-top: 0;
    }
  }

  dt {
    color: var(--black-60);
    font-size: 13px;

    em {
      margin-left: 6px;
      font-style: normal;
      font-family: var(--font-heading);
      font-weight: 600;
    }
  }

  dd {
    margin: 0;
    color: var(--black-100);
    font-size: 15px;
    line-height: 22px;
    overflow-wrap: anywhere;
  }
}

.checks {
  display: grid;
  gap: 8px;
}

@media (max-width: 900px) {
  .stage {
    grid-template-columns: 1fr;
  }

  .meters {
    border-left: 0;
    border-top: 1px solid var(--white-70);
  }

  .caps {
    grid-template-columns: 1fr 1fr;
  }
}
</style>
