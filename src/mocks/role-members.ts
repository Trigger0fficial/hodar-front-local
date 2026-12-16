import { ref } from 'vue'

export interface MockEmployee {
  id: string
  fullName: string
  venueName: string
  departmentName: string
  positionName: string
  roleName: string | null
}

export interface StaffPerson {
  id: string
  fullName: string
  departmentName: string
  positionName: string
  roleNames: string[]
  mock: boolean
}

export interface StaffGroup {
  name: string
  mock: boolean
}

export const PROTECTED_ROLE_NAME = 'Руководитель организации'

export const mockEmployees = ref<MockEmployee[]>([
  {
    id: 'mock-anna',
    fullName: 'Анна Соколова',
    venueName: 'Центральный зал',
    departmentName: 'Бухгалтерия',
    positionName: 'Бухгалтер',
    roleName: 'Оператор видеомониторинга',
  },
  {
    id: 'mock-pavel',
    fullName: 'Павел Орлов',
    venueName: 'Центральный зал',
    departmentName: 'Бухгалтерия',
    positionName: 'Бухгалтер',
    roleName: null,
  },
  {
    id: 'mock-maria',
    fullName: 'Мария Лебедева',
    venueName: 'Центральный зал',
    departmentName: 'Бухгалтерия',
    positionName: 'Кассир',
    roleName: 'Администратор смены',
  },
  {
    id: 'mock-igor',
    fullName: 'Игорь Волков',
    venueName: 'Центральный зал',
    departmentName: 'Кухня',
    positionName: 'Повар',
    roleName: null,
  },
  {
    id: 'mock-olga',
    fullName: 'Ольга Ким',
    venueName: 'Центральный зал',
    departmentName: 'Кухня',
    positionName: 'Повар',
    roleName: 'Руководство и служба контроля',
  },
  {
    id: 'mock-sergey',
    fullName: 'Сергей Новиков',
    venueName: 'Центральный зал',
    departmentName: 'Зал',
    positionName: 'Официант',
    roleName: 'Оператор видеомониторинга',
  },
  {
    id: 'mock-elena',
    fullName: 'Елена Морозова',
    venueName: 'Центральный зал',
    departmentName: 'Зал',
    positionName: 'Администратор зала',
    roleName: null,
  },
  {
    id: 'mock-nikita',
    fullName: 'Никита Белов',
    venueName: 'Центральный зал',
    departmentName: 'Зал',
    positionName: 'Официант',
    roleName: PROTECTED_ROLE_NAME,
  },
])

export function uniqueNames(key: 'departmentName' | 'positionName') {
  return [...new Set(mockEmployees.value.map((person) => person[key]))]
}
