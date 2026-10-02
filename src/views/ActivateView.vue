<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Attention, CloseWifi, Lock, PreviewClose, PreviewOpen } from '@icon-park/vue-next'
import { acceptInvitation, login } from '@/api/auth'
import { ApiError, isUnreachable, NETWORK_MESSAGE } from '@/api/http'
import AppBrand from '@/components/ui/AppBrand.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import AppSquareField from '@/components/ui/AppSquareField.vue'
import AppTextField from '@/components/ui/AppTextField.vue'
import { saveSession } from '@/session'

const route = useRoute()
const router = useRouter()
const token = computed(() => (typeof route.query.token === 'string' ? route.query.token : ''))
const email = ref('')
const password = ref('')
const repeat = ref('')
const passwordVisible = ref(false)
const pending = ref(false)
const entering = ref(false)
const done = ref(false)
const formError = ref('')
const errorTone = ref<'danger' | 'warn'>('danger')
const passwordError = ref('')
const repeatError = ref('')
const path = [
  'Активировать аккаунт',
  'Добавить информацию о заведении',
  'Добавить сотрудников',
  'Подключить камеры',
  'Начать работать',
]

function validate() {
  passwordError.value = password.value.length < 12 ? 'Пароль не короче 12 символов.' : ''
  repeatError.value = password.value !== repeat.value ? 'Пароли не совпадают.' : ''
  return !passwordError.value && !repeatError.value
}

async function submit() {
  formError.value = ''
  if (!token.value) {
    errorTone.value = 'danger'
    formError.value = 'Ссылка приглашения неполная. Откройте письмо ещё раз.'
    return
  }
  if (!validate()) return
  pending.value = true
  try {
    const result = await acceptInvitation(token.value, password.value)
    email.value = result.email
    done.value = true
  } catch (error) {
    errorTone.value = isUnreachable(error) ? 'warn' : 'danger'
    if (isUnreachable(error)) {
      formError.value = NETWORK_MESSAGE
    } else if (error instanceof ApiError && error.status === 400) {
      formError.value = 'Ссылка недействительна или срок приглашения уже прошёл.'
    } else {
      formError.value = 'Не удалось активировать учётную запись.'
    }
  } finally {
    pending.value = false
  }
}

async function enterCabinet() {
  formError.value = ''
  entering.value = true
  try {
    const session = await login(email.value, password.value)
    saveSession(session)
    await router.push({ name: 'home' })
  } catch (error) {
    errorTone.value = isUnreachable(error) ? 'warn' : 'danger'
    formError.value = isUnreachable(error) ? NETWORK_MESSAGE : 'Не удалось открыть кабинет.'
  } finally {
    entering.value = false
  }
}
</script>

<template>
  <main class="gate">
    <section class="gate__entry">
      <AppSquareField />
      <header class="gate__top">
        <AppBrand />
      </header>
      <div class="gate__form">
        <form v-if="!done" novalidate @submit.prevent="submit">
          <h1>Пароль</h1>
          <AppTextField
            v-model="password"
            label="Пароль"
            name="password"
            :type="passwordVisible ? 'text' : 'password'"
            autocomplete="new-password"
            placeholder="Не короче 12 символов"
            required
            :error="passwordError"
            @blur="password && validate()"
          >
            <template #leading>
              <AppIcon :icon="Lock" size="md" />
            </template>
            <template #trailing>
              <button
                class="app-field__toggle"
                type="button"
                :aria-label="passwordVisible ? 'Скрыть пароль' : 'Показать пароль'"
                @click="passwordVisible = !passwordVisible"
              >
                <AppIcon :icon="passwordVisible ? PreviewClose : PreviewOpen" size="md" />
              </button>
            </template>
          </AppTextField>
          <AppTextField
            v-model="repeat"
            label="Ещё раз"
            name="repeat"
            :type="passwordVisible ? 'text' : 'password'"
            autocomplete="new-password"
            required
            :error="repeatError"
            @blur="repeat && validate()"
          >
            <template #leading>
              <AppIcon :icon="Lock" size="md" />
            </template>
          </AppTextField>
          <p v-if="formError" class="app-alert" :class="{ 'app-alert--warn': errorTone === 'warn' }" role="alert">
            <AppIcon :icon="errorTone === 'warn' ? CloseWifi : Attention" size="sm" />
            <span>{{ formError }}</span>
          </p>
          <AppButton type="submit" block :loading="pending" :disabled="pending">
            {{ pending ? 'Активируем…' : 'Активировать' }}
          </AppButton>
        </form>
        <div v-else class="gate__done">
          <p v-if="formError" class="app-alert" :class="{ 'app-alert--warn': errorTone === 'warn' }" role="alert">
            <AppIcon :icon="errorTone === 'warn' ? CloseWifi : Attention" size="sm" />
            <span>{{ formError }}</span>
          </p>
          <AppButton type="button" block :loading="entering" :disabled="entering" @click="enterCabinet">
            {{ entering ? 'Входим…' : 'Войти в личный кабинет' }}
          </AppButton>
        </div>
      </div>
    </section>
    <section class="gate__reference" aria-label="Что дальше">
      <AppSquareField />
      <div class="next">
        <div class="next__lead">
          <p>Дальше по контуру</p>
          <h2>Пять шагов до смены</h2>
        </div>
        <ol>
          <li v-for="(item, index) in path" :key="item" :data-now="index === 0">
            <span>{{ String(index + 1).padStart(2, '0') }}</span>
            <b>{{ item }}</b>
          </li>
        </ol>
      </div>
    </section>
  </main>
</template>

<style lang="scss" scoped>
.gate {
  display: grid;
  min-height: 100vh;
  grid-template-columns: minmax(380px, 0.82fr) minmax(0, 1.18fr);
  background: var(--black-100);
  color: var(--white-100);
}

.gate__entry,
.gate__reference {
  position: relative;
  min-height: 100vh;
}

.gate__entry {
  display: grid;
  grid-template-rows: auto 1fr;
  padding: 32px 40px 36px;
  overflow: hidden;
}

.gate__reference {
  display: grid;
  align-content: safe center;
  padding: 56px 64px;
  overflow: auto;
  background: var(--black-90);
  border-left: 1px solid var(--black-80);
}

.next {
  position: relative;
  z-index: 1;
  display: grid;
  gap: 32px;
  width: 100%;
}

.next__lead p {
  margin-bottom: 12px;
  color: var(--violet-light);
  font-family: var(--font-heading);
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.next__lead h2 {
  color: var(--white-100);
  font-family: var(--font-heading);
  font-size: clamp(32px, 2.6vw, 44px);
  font-weight: 600;
  letter-spacing: -0.03em;
  line-height: 1.08;
}

.next ol {
  display: grid;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.next li {
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr);
  align-items: center;
  min-height: 72px;
  padding: 0 24px;
  border: 1px solid var(--black-80);
  border-radius: 16px;
  background: var(--black-100);
  color: var(--white-60);
}

.next li span {
  color: var(--white-60);
  font-family: var(--font-heading);
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.next li b {
  font-family: var(--font-heading);
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.25;
}

.next li[data-now='true'] {
  border-color: var(--violet);
  color: var(--white-100);
}

.next li[data-now='true'] span {
  color: var(--violet-light);
}

.gate__top,
.gate__form {
  position: relative;
  z-index: 1;
}

.gate__form {
  display: grid;
  align-content: center;
  justify-items: center;
  width: 100%;
}

.gate__form form,
.gate__done {
  display: grid;
  gap: 16px;
  width: min(420px, 100%);
}

h1 {
  margin-bottom: 8px;
  font-family: var(--font-heading);
  font-size: 40px;
  font-weight: 600;
  letter-spacing: -0.03em;
  line-height: 1.05;
}

.gate__form :deep(.app-field__label) {
  color: var(--white-60);
}

@media (max-width: 900px) {
  .gate {
    grid-template-columns: 1fr;
  }

  .gate__reference {
    display: none;
  }
}
</style>
