<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Attention, Check, Close, CloseWifi, Forbid, Plus } from '@icon-park/vue-next'
import {
  customerActivity,
  listCustomers,
  listLicenses,
  type Customer,
  type IssuedLicense,
  type OrganizationActivity,
} from '@/api/customers'
import { isUnreachable, NETWORK_MESSAGE } from '@/api/http'
import CustomerCreateDrawer from '@/components/CustomerCreateDrawer.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppIcon from '@/components/ui/AppIcon.vue'

const customers = ref<Customer[]>([])
const licenses = ref<IssuedLicense[]>([])
const activities = ref<Record<string, OrganizationActivity | null>>({})
const loading = ref(true)
const loadError = ref('')
const drawerOpen = ref(false)
const selected = ref<Customer | null>(null)

function licenseOf(customer: Customer) {
  const own = licenses.value.filter((item) => item.customer?.id === customer.id)
  return own.find((item) => item.isActive) ?? own[0] ?? null
}

function licenseLabel(customer: Customer) {
  const license = licenseOf(customer)
  if (!license) return 'Нет лицензии'
  if (license.status === 'issued') return 'Выдана'
  if (license.status === 'suspended') return 'Приостановлена'
  if (license.status === 'revoked') return 'Отозвана'
  return license.status
}

function accountMark(customer: Customer) {
  const activity = activities.value[customer.id]
  const activated = Boolean(activity?.activatedAt)
  if (!customer.isActive) return 'off'
  if (!activated) return 'wait'
  if (!activity?.accountActive) return 'off'
  return 'on'
}

function accountIcon(customer: Customer) {
  const mark = accountMark(customer)
  if (mark === 'on') return Check
  if (mark === 'wait') return Close
  return Forbid
}

function accountTitle(customer: Customer) {
  const mark = accountMark(customer)
  if (mark === 'on') return 'Аккаунт активен'
  if (mark === 'wait') return 'Аккаунт не активирован'
  return 'Аккаунт неактивен'
}

function openCreate() {
  selected.value = null
  drawerOpen.value = true
}

function openCustomer(customer: Customer) {
  selected.value = customer
  drawerOpen.value = true
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const [customerList, licenseList] = await Promise.all([listCustomers(), listLicenses()])
    customers.value = customerList
    licenses.value = licenseList
    const rows = await Promise.all(
      customerList.map(async (customer) => {
        try {
          return [customer.id, await customerActivity(customer.id)] as const
        } catch {
          return [customer.id, null] as const
        }
      }),
    )
    activities.value = Object.fromEntries(rows)
  } catch (error) {
    loadError.value = isUnreachable(error) ? NETWORK_MESSAGE : 'Не удалось загрузить список клиентов.'
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <section class="clients">
    <header class="clients__header">
      <div>
        <p class="clients__kicker">Организации</p>
        <h1>Клиенты</h1>
      </div>
      <AppButton @click="openCreate">
        <AppIcon :icon="Plus" size="sm" />
        Добавить клиента
      </AppButton>
    </header>

    <div class="clients__sheet">
      <p v-if="loading" class="clients__state">Загружаем клиентов…</p>
      <p v-else-if="loadError" class="app-alert" :class="{ 'app-alert--warn': loadError === NETWORK_MESSAGE }" role="alert">
        <AppIcon :icon="loadError === NETWORK_MESSAGE ? CloseWifi : Attention" size="sm" />
        <span>{{ loadError }}</span>
      </p>
      <p v-else-if="customers.length === 0" class="clients__state">
        Клиентов пока нет. Добавьте первого.
      </p>
      <table v-else>
        <thead>
          <tr>
            <th>Название</th>
            <th>Тип</th>
            <th>ИНН</th>
            <th>Почта</th>
            <th>Телефон</th>
            <th>Статус</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="customer in customers" :key="customer.id" class="clients__row" @click="openCustomer(customer)">
            <td>
              <div class="clients__name">
                <div>
                  <strong>{{ customer.name }}</strong>
                  <span v-if="customer.legalName" class="clients__legal">{{ customer.legalName }}</span>
                </div>
                <span class="clients__mark" :data-state="accountMark(customer)" :title="accountTitle(customer)">
                  <AppIcon :icon="accountIcon(customer)" size="sm" />
                </span>
              </div>
            </td>
            <td>{{ customer.customerType?.name || 'Не указан' }}</td>
            <td>{{ customer.inn || 'Не указан' }}</td>
            <td>{{ customer.contactEmail || 'Не указан' }}</td>
            <td>{{ customer.contactPhone || 'Не указан' }}</td>
            <td>
              <span class="clients__status" :data-status="licenseOf(customer)?.status || 'none'">
                {{ licenseLabel(customer) }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <CustomerCreateDrawer v-model:open="drawerOpen" :customer="selected" @created="load" @saved="load" />
  </section>
</template>

<style lang="scss" scoped>
.clients__header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 24px;

  h1 {
    font-family: var(--font-heading);
    font-size: 40px;
    font-weight: 600;
    letter-spacing: -0.03em;
    line-height: 1.05;
  }
}

.clients__kicker {
  margin-bottom: 10px;
  color: var(--violet-light);
  font-family: var(--font-heading);
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.clients__sheet {
  overflow: auto;
  border: 1px solid var(--black-80);
  border-radius: var(--radius-xl);
  background: var(--white-100);
  color: var(--black-100);
}

.clients__state {
  padding: 28px;
  color: var(--black-70);
}

.clients__sheet .app-alert {
  margin: 20px;
}

table {
  width: 100%;
  border-collapse: collapse;
}

th,
td {
  padding: 16px 18px;
  text-align: left;
  vertical-align: top;
}

th {
  color: var(--black-60);
  font-family: var(--font-heading);
  font-size: 13px;
  font-weight: 600;
  border-bottom: 1px solid var(--white-80);
}

td {
  border-bottom: 1px solid var(--white-90);
  font-size: 14px;
  line-height: 20px;

  strong {
    display: block;
    color: var(--black-100);
    font-family: var(--font-heading);
    font-size: 15px;
  }
}

.clients__name {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.clients__mark {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  margin-top: 2px;
  border-radius: 50%;
  color: var(--black-70);

  &[data-state='on'] {
    color: var(--green);
  }

  &[data-state='wait'] {
    color: var(--black-60);
  }
}

.clients__legal {
  display: block;
  margin-top: 2px;
  color: var(--black-60);
}

tr:last-child td {
  border-bottom: 0;
}

.clients__row {
  cursor: pointer;
}

tbody tr:hover td {
  background: var(--white-90);
}

.clients__status {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--white-80);
  color: var(--black-70);
  font-family: var(--font-heading);
  font-size: 13px;
  font-weight: 600;

  &[data-status='issued'] {
    border: 1px solid var(--green);
    background: var(--white-100);
    color: var(--green);
  }

  &[data-status='revoked'] {
    border: 1px solid var(--red);
    background: var(--white-100);
    color: var(--red);
  }
}

@media (max-width: 980px) {
  .clients__header {
    align-items: stretch;
    flex-direction: column;
  }

  .clients__header h1 {
    font-size: 32px;
  }
}
</style>
