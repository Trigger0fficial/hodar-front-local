<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { Attention, CloseWifi, Plus, Write } from '@icon-park/vue-next'
import { listCatalogModels, syncCatalogModel, type CatalogModel } from '@/api/customers'
import { isUnreachable, NETWORK_MESSAGE } from '@/api/http'
import AppButton from '@/components/ui/AppButton.vue'
import AppDrawer from '@/components/ui/AppDrawer.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import AppSwitch from '@/components/ui/AppSwitch.vue'
import AppTextArea from '@/components/ui/AppTextArea.vue'
import AppTextField from '@/components/ui/AppTextField.vue'

const models = ref<CatalogModel[]>([])
const loading = ref(true)
const loadError = ref('')
const open = ref(false)
const selected = ref<CatalogModel | null>(null)
const editing = ref(false)
const pending = ref(false)
const formError = ref('')
const fieldErrors = reactive<Record<string, string>>({})
const form = reactive({
  externalModelId: '',
  name: '',
  architecture: '',
  purpose: '',
  description: '',
  active: true,
})

function resetForm() {
  form.externalModelId = ''
  form.name = ''
  form.architecture = ''
  form.purpose = ''
  form.description = ''
  form.active = true
  formError.value = ''
  Object.keys(fieldErrors).forEach((key) => delete fieldErrors[key])
}

function fill(model: CatalogModel) {
  form.externalModelId = model.externalModelId
  form.name = model.name
  form.architecture = model.architecture
  form.purpose = model.purpose ?? ''
  form.description = model.description ?? ''
  form.active = model.status === 'active'
}

function openCreate() {
  selected.value = null
  editing.value = true
  resetForm()
  open.value = true
}

function openModel(model: CatalogModel) {
  selected.value = model
  editing.value = false
  fill(model)
  formError.value = ''
  open.value = true
}

function validate() {
  fieldErrors.externalModelId = form.externalModelId.trim() ? '' : 'Укажите внешний код.'
  fieldErrors.name = form.name.trim() ? '' : 'Укажите название.'
  fieldErrors.architecture = form.architecture.trim() ? '' : 'Укажите тип модели.'
  return !fieldErrors.externalModelId && !fieldErrors.name && !fieldErrors.architecture
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    models.value = await listCatalogModels()
  } catch (error) {
    loadError.value = isUnreachable(error) ? NETWORK_MESSAGE : 'Не удалось загрузить модели.'
  } finally {
    loading.value = false
  }
}

async function save() {
  formError.value = ''
  if (!validate()) return
  pending.value = true
  try {
    await syncCatalogModel({
      externalModelId: (selected.value?.externalModelId || form.externalModelId).trim(),
      name: form.name.trim(),
      architecture: form.architecture.trim(),
      purpose: form.purpose.trim() || undefined,
      description: form.description.trim() || undefined,
      status: form.active ? 'active' : 'inactive',
      syncedAt: new Date().toISOString(),
    })
    open.value = false
    await load()
  } catch (error) {
    formError.value = isUnreachable(error) ? NETWORK_MESSAGE : 'Не удалось сохранить модель.'
  } finally {
    pending.value = false
  }
}

onMounted(load)
</script>

<template>
  <section class="catalog">
    <header class="catalog__header">
      <div>
        <p class="catalog__kicker">Каталог</p>
        <h1>ИИ Модели</h1>
      </div>
      <AppButton @click="openCreate">
        <AppIcon :icon="Plus" size="sm" />
        Добавить модель
      </AppButton>
    </header>

    <div class="catalog__sheet">
      <p v-if="loading" class="catalog__state">Загружаем модели…</p>
      <p v-else-if="loadError" class="app-alert" :class="{ 'app-alert--warn': loadError === NETWORK_MESSAGE }" role="alert">
        <AppIcon :icon="loadError === NETWORK_MESSAGE ? CloseWifi : Attention" size="sm" />
        <span>{{ loadError }}</span>
      </p>
      <p v-else-if="!models.length" class="catalog__state">Моделей пока нет. Добавьте первую.</p>
      <table v-else>
        <thead>
          <tr>
            <th>Название</th>
            <th>Тип</th>
            <th>Назначение</th>
            <th>Статус</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="model in models" :key="model.id" class="catalog__row" @click="openModel(model)">
            <td>
              <strong>{{ model.name }}</strong>
              <span class="catalog__meta">{{ model.externalModelId }}</span>
            </td>
            <td>{{ model.architecture }}</td>
            <td>{{ model.purpose || 'Не указано' }}</td>
            <td>
              <span class="catalog__status" :data-on="model.status === 'active'">
                {{ model.status === 'active' ? 'Активна' : 'Неактивна' }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <AppDrawer :open="open" :title="selected ? 'Модель' : 'Новая модель'" @close="open = false">
      <template v-if="selected" #tools>
        <button type="button" class="entity-pen" :data-on="editing" :aria-label="editing ? 'Свернуть' : 'Редактировать'" @click="editing = !editing">
          <AppIcon :icon="Write" size="md" />
        </button>
      </template>
      <p v-if="formError" class="app-alert" :class="{ 'app-alert--warn': formError === NETWORK_MESSAGE }" role="alert">
        <AppIcon :icon="formError === NETWORK_MESSAGE ? CloseWifi : Attention" size="sm" />
        <span>{{ formError }}</span>
      </p>
      <div class="entity-fold" :data-open="editing || !selected">
        <div class="entity-fold__clip">
          <div class="entity-fold__panel">
            <article v-if="selected" class="entity-card">
              <span>{{ selected.architecture }}</span>
              <strong>{{ selected.name }}</strong>
              <small>{{ selected.purpose || 'Назначение не указано' }}</small>
              <em :data-on="selected.status === 'active'">{{ selected.status === 'active' ? 'Активна' : 'Неактивна' }}</em>
            </article>
          </div>
        </div>
        <div class="entity-fold__clip">
          <form class="entity-fields" novalidate @submit.prevent="save">
            <AppTextField v-if="!selected" v-model="form.externalModelId" label="Внешний код" name="externalModelId" required :error="fieldErrors.externalModelId" @blur="validate()" />
            <p v-else class="entity-note">Код {{ selected.externalModelId }}</p>
            <AppTextField v-model="form.name" label="Название" name="modelName" required :error="fieldErrors.name" @blur="validate()" />
            <AppTextField v-model="form.architecture" label="Тип модели" name="architecture" required :error="fieldErrors.architecture" @blur="validate()" />
            <AppTextField v-model="form.purpose" label="Назначение" name="purpose" />
            <AppTextArea v-model="form.description" label="Описание" name="description" />
            <AppSwitch v-model="form.active" name="modelActive" label="Модель активна" hint="В тариф попадает только активная модель." />
          </form>
        </div>
      </div>
      <template #footer>
        <div class="entity-actions">
          <AppButton variant="white" type="button" :disabled="pending" @click="open = false">Отмена</AppButton>
          <AppButton type="button" :loading="pending" :disabled="pending || (!editing && Boolean(selected))" @click="save">
            {{ pending ? 'Сохраняем…' : selected ? 'Сохранить' : 'Создать' }}
          </AppButton>
        </div>
      </template>
    </AppDrawer>
  </section>
</template>

