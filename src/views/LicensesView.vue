<script setup lang="ts">
import { computed, ref } from 'vue'
import LicenseIssueDrawer from '@/components/admin/LicenseIssueDrawer.vue'
import { platform, platformError, type License, type LicenseAction } from '@/api/platform'
import AdminList from '@/components/admin/AdminList.vue'
import AdminStatus from '@/components/admin/AdminStatus.vue'
import { useAdminList } from '@/components/admin/useAdminList'
import { formatLicenseDate as formatDate, licensePeriod as period, licenseStatus as status } from '@/components/admin/license-display'
import { BuildingOne } from '@icon-park/vue-next'
import { AppButton, AppDrawer, AppIcon, AppModal } from '@/components/ui'

const list = useAdminList(platform.licenses, item => item.customer.name)
const { byId, rows, loading, error: listError } = list
const columns = ['Организация', 'Тариф', 'Период действия', 'Статус', 'Внешний идентификатор'].map(label => ({ label }))
const mode = ref<'create' | 'detail' | null>(null)
const license = ref<License>()
const pending = ref(false)
const detailLoading = ref(false)
const confirmation = ref(false)
const error = ref('')
const notice = ref('')
let requestNumber = 0

const canResume = computed(() => license.value?.status === 'suspended' && Date.parse(license.value.expiresAt) > Date.now())

async function open(id: string) {
  const request = ++requestNumber
  error.value = ''
  notice.value = ''
  license.value = byId.value.get(id)
  mode.value = 'detail'
  detailLoading.value = true
  try {
    const result = await platform.license(id)
    if (request === requestNumber) license.value = result
  } catch (issue) {
    if (request === requestNumber) error.value = platformError(issue, 'Не удалось загрузить лицензию.')
  } finally {
    if (request === requestNumber) detailLoading.value = false
  }
}

function close() {
  if (pending.value || confirmation.value) return
  requestNumber++
  mode.value = null
}

function issued(result: License) {
  list.store(result)
  license.value = result
  notice.value = 'Лицензия выпущена.'
  error.value = ''
  mode.value = 'detail'
}

function closeConfirmation() {
  if (!pending.value) confirmation.value = false
}

async function change(action: LicenseAction) {
  if (!license.value || pending.value || detailLoading.value) return
  error.value = ''
  notice.value = ''
  pending.value = true
  try {
    const result = await platform.changeLicense(license.value.id, action)
    list.store(result)
    license.value = result
    notice.value = { suspend: 'Лицензия приостановлена.', resume: 'Лицензия возобновлена.', revoke: 'Лицензия отозвана.' }[action]
  } catch (issueError) {
    error.value = platformError(issueError, 'Не удалось изменить состояние лицензии.')
  } finally {
    confirmation.value = false
    pending.value = false
  }
}
</script>

<template>
  <AdminList title="Лицензии" action="Выпустить лицензию" empty="Лицензий пока нет" :columns="columns" :rows="rows"
    :loading="loading" :error="listError" @create="mode = 'create'" @select="open" @retry="list.load">
    <template #cells="{ id }">
      <td>{{ byId.get(id)?.customer.name }}</td>
      <td>{{ byId.get(id)?.licensePlan.name }}</td>
      <td>{{ period(byId.get(id)) }}</td>
      <td><AdminStatus v-bind="status(byId.get(id))" /></td>
      <td>{{ byId.get(id)?.issuerServiceRef || '—' }}</td>
    </template>
  </AdminList>

  <LicenseIssueDrawer :open="mode === 'create'" @close="close" @issued="issued" />

  <AppDrawer admin :open="mode === 'detail'" title="Лицензия" @close="close">
    <div v-if="license" class="admin-form">
      <section class="admin-block">
        <h3 class="admin-cell"><AppIcon :icon="BuildingOne" size="md" />{{ license.customer.name }}</h3>
        <p class="admin-hint">Тариф {{ license.licensePlan.name }}</p>
        <AdminStatus v-bind="status(license)" />
      </section>
      <section class="admin-block">
        <h3>Период действия</h3>
        <dl class="admin-data admin-data--dates">
          <dt>Начало</dt><dd>{{ formatDate(license.startsAt) }}</dd>
          <dt>Окончание</dt><dd>{{ formatDate(license.expiresAt) }}</dd>
        </dl>
      </section>
      <section class="admin-block">
        <h3>Сведения</h3>
        <dl class="admin-data">
          <dt>Номер лицензии</dt><dd>{{ license.licenseNumber }}</dd>
          <dt>Внешний идентификатор</dt><dd>{{ license.issuerServiceRef || '—' }}</dd>
          <dt>Дата выпуска</dt><dd>{{ formatDate(license.issuedAt) }}</dd>
          <template v-if="license.revokedAt"><dt>Дата отзыва</dt><dd>{{ formatDate(license.revokedAt) }}</dd></template>
        </dl>
      </section>
    </div>
    <p v-if="detailLoading" class="admin-hint" role="status">Загрузка…</p>
    <p v-if="error" class="admin-feedback" role="alert">{{ error }}</p>
    <p v-if="notice" class="admin-feedback" role="status">{{ notice }}</p>
    <template v-if="license && license.status !== 'revoked'" #footer>
      <AppButton v-if="license.status === 'issued'" variant="white" :disabled="pending || detailLoading" @click="change('suspend')">Приостановить</AppButton>
      <AppButton v-if="canResume" :disabled="pending || detailLoading" @click="change('resume')">Возобновить</AppButton>
      <AppButton variant="white" class="admin-danger" :disabled="pending || detailLoading" @click="confirmation = true">Отозвать</AppButton>
    </template>
  </AppDrawer>

  <AppModal :open="confirmation" title="Отозвать лицензию?" compact @close="closeConfirmation">
    Восстановить лицензию после отзыва нельзя.
    <template #actions>
      <AppButton class="action-back" variant="white" :disabled="pending" @click="closeConfirmation">Отмена</AppButton>
      <AppButton class="admin-revoke" :loading="pending" @click="change('revoke')">Отозвать</AppButton>
    </template>
  </AppModal>
</template>
