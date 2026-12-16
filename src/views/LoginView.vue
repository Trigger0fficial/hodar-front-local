<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowRight,
  Attention,
  BuildingOne,
  CloseWifi,
  Lock,
  Mail,
  Peoples,
  PictureOne,
  PreviewClose,
  PreviewOpen,
} from '@icon-park/vue-next'
import { loginToCabinet } from '@/api/auth'
import { ApiError, isUnreachable } from '@/api/http'
import AppBrand from '@/components/ui/AppBrand.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import AppSquareField from '@/components/ui/AppSquareField.vue'
import AppTextField from '@/components/ui/AppTextField.vue'
import { saveSession } from '@/session'

const route = useRoute()
const router = useRouter()
const email = ref('')
const password = ref('')
const passwordVisible = ref(false)
const pending = ref(false)
const formError = ref('')
const errorTone = ref<'danger' | 'warn'>('danger')

const slides = [
  {
    icon: BuildingOne,
    title: 'Заведения',
    text: 'Точка либо в кадре, либо молчит. Пока она на смене, нарушения приходят сразу и занимают место в лицензии. Выключили зал — лента затихла, лимит освободился.',
  },
  {
    icon: Peoples,
    title: 'Роли',
    text: 'Лента не общая. Руководитель видит организацию целиком, сотрудник зала — только свой периметр. Чужой отдел в список не попадает.',
  },
  {
    icon: PictureOne,
    title: 'Карточка',
    text: 'Одно доказательство, не папка файлов. Кадр или короткий ролик, чек-лист и статус. Новое берут в работу, пока гость ещё за столом.',
  },
]

const activeSlide = ref(0)
let slideTimer: number | undefined

function showSlide(index: number) {
  activeSlide.value = (index + slides.length) % slides.length
}

function nextSlide() {
  showSlide(activeSlide.value + 1)
}

function startSlides() {
  stopSlides()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return
  }
  slideTimer = window.setInterval(nextSlide, 6800)
}

function stopSlides() {
  if (slideTimer) {
    window.clearInterval(slideTimer)
    slideTimer = undefined
  }
}

onMounted(startSlides)
onUnmounted(stopSlides)

watch([email, password], () => {
  if (!pending.value) {
    formError.value = ''
  }
})

function nextPath() {
  const redirect = route.query.redirect
  if (
    typeof redirect === 'string' &&
    redirect.startsWith('/') &&
    !redirect.startsWith('//') &&
    !redirect.startsWith('/login')
  ) {
    return redirect
  }
  return { name: 'home' as const }
}

async function submit() {
  pending.value = true

  try {
    const session = await loginToCabinet(email.value.trim(), password.value)
    saveSession(session)
    await router.push(nextPath())
  } catch (error) {
    if (isUnreachable(error)) {
      errorTone.value = 'warn'
      formError.value =
        error instanceof ApiError
          ? error.message
          : 'Похоже, сеть нестабильна. Перезагрузите подключение и попробуйте ещё раз.'
    } else if (error instanceof ApiError && (error.status === 400 || error.status === 401)) {
      errorTone.value = 'danger'
      formError.value = 'Неверный логин или пароль'
    } else {
      errorTone.value = 'danger'
      formError.value = 'Не удалось выполнить вход. Попробуйте ещё раз.'
    }
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <div class="gate">
    <section class="gate__entry">
      <AppSquareField />
      <header class="gate__top">
        <AppBrand />
      </header>

      <div class="gate__form">
        <h2>Вход в контур</h2>

        <form @submit.prevent="submit">
          <AppTextField
            v-model="email"
            label="Почта"
            name="email"
            type="email"
            autocomplete="username"
            placeholder="name@company.ru"
            :invalid="errorTone === 'danger' && Boolean(formError)"
          >
            <template #leading>
              <AppIcon :icon="Mail" size="md" />
            </template>
          </AppTextField>

          <AppTextField
            v-model="password"
            label="Пароль"
            name="password"
            :type="passwordVisible ? 'text' : 'password'"
            autocomplete="current-password"
            placeholder="Не короче 9 символов"
            :invalid="errorTone === 'danger' && Boolean(formError)"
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

          <div class="login-submit">
            <div class="login-note" :class="{ 'login-note--open': formError }">
              <div class="login-note__clip">
                <p
                  class="app-alert"
                  :class="{ 'app-alert--warn': errorTone === 'warn' }"
                  :role="formError ? 'alert' : undefined"
                >
                  <AppIcon :icon="errorTone === 'warn' ? CloseWifi : Attention" size="sm" />
                  <span>{{ formError }}</span>
                </p>
              </div>
            </div>

          <AppButton type="submit" block :loading="pending" :disabled="pending">
            {{ pending ? 'Входим…' : 'Войти' }}
            <AppIcon v-if="!pending" :icon="ArrowRight" size="sm" />
          </AppButton>
          </div>
        </form>
      </div>
    </section>

    <section class="gate__reference" aria-label="О контуре организации">
      <div
        class="brief"
        @mouseenter="stopSlides"
        @mouseleave="startSlides"
        @focusin="stopSlides"
        @focusout="startSlides"
      >
        <div class="brief__lead">
          <p class="brief__kicker">Контур организации</p>
          <h1>Нарушение видно на смене, а не в отчёте назавтра.</h1>
          <p class="brief__lede">
            Пока смена открыта, зал не уходит в архив. Точка в кадре отдаёт нарушение
            сразу: кто имеет право его видеть и чем оно подтверждено. Один кадр или
            короткий ролик, чек-лист и статус — ещё до того, как гость попросит счёт.
          </p>
        </div>

        <div class="brief__board">
          <button
            v-for="(slide, index) in slides"
            :key="slide.title"
            type="button"
            class="brief__card"
            :data-on="index === activeSlide"
            :aria-current="index === activeSlide ? 'true' : undefined"
            @click="showSlide(index)"
          >
            <span class="brief__index">{{ String(index + 1).padStart(2, '0') }}</span>
            <span class="brief__mark">
              <AppIcon :icon="slide.icon" size="lg" />
            </span>
            <strong>{{ slide.title }}</strong>
            <span class="brief__text">{{ slide.text }}</span>
            <span v-if="index === activeSlide" class="brief__meter" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>

  </div>
</template>

<style lang="scss" scoped>
@use '../styles/tokens' as *;

.gate {
  display: grid;
  min-height: 100vh;
  grid-template-columns: minmax(380px, 0.82fr) minmax(0, 1.18fr);
  background: var(--black-100);
  color: var(--white-100);

  &__entry,
  &__reference {
    position: relative;
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    padding: 32px 40px 36px;
  }

  &__entry {
    display: grid;
    grid-template-rows: auto 1fr;
    overflow: hidden;
    background: var(--black-100);
  }

  &__reference {
    display: grid;
    align-content: safe center;
    padding: 48px 56px;
    overflow: auto;
    background: var(--black-90);
    border-left: 1px solid var(--black-80);
  }

  &__top,
  &__form,
  .brief {
    position: relative;
    z-index: 1;
  }

  &__form {
    justify-self: center;
    align-self: center;
    width: min(420px, 100%);
    margin: 0;

    h2 {
      margin-bottom: 28px;
      color: var(--white-100);
      font-family: var(--font-heading);
      font-size: 40px;
      font-weight: 600;
      line-height: 1.1;
      letter-spacing: -0.03em;
    }

    :deep(.app-field__label) {
      color: var(--white-60);
    }
  }

  form {
    display: grid;
    gap: 16px;
  }
}

.login-note {
  display: grid;
  grid-template-rows: 0fr;
  margin-bottom: 0;
  opacity: 0;
  transform: translateY(-8px);
  transition:
    grid-template-rows 0.62s cubic-bezier(0.4, 0, 0.2, 1),
    margin-bottom 0.62s cubic-bezier(0.4, 0, 0.2, 1),
    opacity 0.45s cubic-bezier(0.4, 0, 0.2, 1),
    transform 0.62s cubic-bezier(0.4, 0, 0.2, 1);

  &--open {
    grid-template-rows: 1fr;
    margin-bottom: 16px;
    opacity: 1;
    transform: none;
  }

  &__clip {
    min-height: 0;
    overflow: hidden;
  }
}

.brief {
  display: grid;
  gap: 40px;
  width: 100%;

  &__kicker {
    margin-bottom: 16px;
    color: var(--violet-light);
    font-family: var(--font-heading);
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }

  h1 {
    font-family: var(--font-heading);
    font-size: clamp(32px, 2.6vw, 44px);
    font-weight: 600;
    line-height: 1.08;
    letter-spacing: -0.03em;
  }

  &__lede {
    max-width: 62ch;
    margin-top: 16px;
    color: var(--white-60);
    font-size: 16px;
    line-height: 24px;
  }

  &__board {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
  }

  &__card {
    position: relative;
    display: grid;
    align-content: start;
    gap: 12px;
    padding: 20px 20px 24px;
    overflow: hidden;
    border: 1px solid var(--black-80);
    border-radius: 16px;
    background: var(--black-100);
    color: var(--white-60);
    font: inherit;
    text-align: left;
    cursor: pointer;

    strong {
      color: var(--white-100);
      font-family: var(--font-heading);
      font-size: 20px;
      font-weight: 600;
      letter-spacing: -0.02em;
    }

    &[data-on='true'] {
      border-color: var(--violet);
    }
  }

  &__index {
    color: var(--white-60);
    font-family: var(--font-heading);
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.08em;
  }

  &__card[data-on='true'] &__index {
    color: var(--violet-light);
  }

  &__mark {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border: 1px solid var(--black-80);
    border-radius: 50%;
    color: var(--violet-light);
  }

  &__text {
    font-size: 14px;
    line-height: 22px;
  }

  &__meter {
    position: absolute;
    top: 0;
    left: 0;
    width: 0;
    height: 2px;
    background: var(--violet);
    animation: brief-meter 6.8s linear forwards;
  }

  &:hover &__meter,
  &:focus-within &__meter {
    animation-play-state: paused;
  }
}

@keyframes brief-meter {
  to {
    width: 100%;
  }
}

@media (max-width: 1280px) {
  .brief__board {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 980px) {
  .gate {
    grid-template-columns: 1fr;
  }

  .gate__entry,
  .gate__reference {
    min-height: 0;
    padding: 24px 20px 32px;
  }

  .gate__reference {
    align-content: start;
    border-left: 0;
    border-top: 1px solid var(--black-80);
  }

  .gate__form {
    margin-bottom: 8px;
  }

  .brief h1 {
    font-size: 32px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .brief__meter,
  .login-note {
    transition: none;
    animation: none;
  }
}
</style>
