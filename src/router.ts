import { createRouter, createWebHistory } from 'vue-router'
import { cabinetFor } from '@/cabinet'
import AppShell from '@/layouts/AppShell.vue'
import { currentUser, restoreSession } from '@/session'
import CustomersView from '@/views/CustomersView.vue'
import ActivateView from '@/views/ActivateView.vue'
import LicensesView from '@/views/LicensesView.vue'
import LoginView from '@/views/LoginView.vue'
import ModelsView from '@/views/ModelsView.vue'
import EmployeesView from '@/views/EmployeesView.vue'
import OrganizationView from '@/views/OrganizationView.vue'
import OrganizationPlanView from '@/views/OrganizationPlanView.vue'
import RolesView from '@/views/RolesView.vue'
import PlansView from '@/views/PlansView.vue'
import SectionView from '@/views/SectionView.vue'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: LoginView,
      meta: { guest: true },
    },
    {
      path: '/activate-account',
      name: 'activate-account',
      component: ActivateView,
    },
    {
      path: '/',
      component: AppShell,
      children: [
        {
          path: '',
          name: 'home',
          component: SectionView,
          meta: {
            title: 'Основное',
            lede: 'Отсюда открываются организации, тарифы и лицензии.',
            kicker: 'Кабинет администратора',
          },
        },
        {
          path: 'organizations',
          name: 'organizations',
          component: CustomersView,
          meta: { cabinet: 'admin' },
        },
        {
          path: 'models',
          name: 'models',
          component: ModelsView,
          meta: { cabinet: 'admin' },
        },
        {
          path: 'tariffs',
          name: 'tariffs',
          component: PlansView,
          meta: { cabinet: 'admin' },
        },
        {
          path: 'licenses',
          name: 'licenses',
          component: LicensesView,
          meta: { cabinet: 'admin' },
        },
        {
          path: 'organization',
          name: 'organization',
          component: OrganizationView,
          meta: { cabinet: 'organization' },
        },
        {
          path: 'employees',
          name: 'employees',
          component: EmployeesView,
          meta: { cabinet: 'organization' },
        },
        {
          path: 'roles',
          name: 'roles',
          component: RolesView,
          meta: { cabinet: 'organization' },
        },
        {
          path: 'plan',
          name: 'organization-plan',
          component: OrganizationPlanView,
          meta: { cabinet: 'organization' },
        },
        {
          path: 'account',
          name: 'account',
          component: SectionView,
          meta: {
            title: 'Личный кабинет',
            lede: 'Учётная запись, с которой открыт этот кабинет.',
            kicker: 'Профиль',
          },
        },
        {
          path: 'settings',
          name: 'settings',
          component: SectionView,
          meta: {
            title: 'Настройки',
            lede: 'Параметры кабинета. Раздел ещё собирается.',
            kicker: 'Профиль',
          },
        },
        {
          path: 'cabinet',
          name: 'unknown-role',
          component: SectionView,
          meta: {
            title: 'Кабинет ещё не открыт',
            lede: 'Для этой роли отдельный интерфейс появится позже.',
            kicker: 'Роль',
          },
        },
      ],
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
})

function internalPath(value: unknown) {
  if (
    typeof value === 'string' &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.startsWith('/login') &&
    !value.startsWith('/activate-account')
  ) {
    return value
  }
  return { name: 'home' as const }
}

router.beforeEach(async (to) => {
  const live = await restoreSession()

  if (to.name === 'activate-account') {
    return true
  }

  if (to.meta.guest) {
    if (live) {
      return internalPath(to.query.redirect)
    }
    return true
  }

  if (!live) {
    return {
      name: 'login',
      query: to.fullPath === '/' ? undefined : { redirect: to.fullPath },
    }
  }

  const cabinet = cabinetFor(currentUser.value?.roles)
  const landing = cabinet === 'organization' ? { name: 'organization' as const } : { name: 'organizations' as const }
  if (to.meta.cabinet && to.meta.cabinet !== cabinet) {
    return cabinet ? landing : { name: 'unknown-role' }
  }
  if (!cabinet && to.name !== 'unknown-role' && to.name !== 'account' && to.name !== 'settings') {
    return { name: 'unknown-role' }
  }
  if (cabinet && (to.name === 'home' || to.name === 'unknown-role')) {
    return landing
  }

  return true
})
