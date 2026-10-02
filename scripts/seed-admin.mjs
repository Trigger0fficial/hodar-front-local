import { execFileSync } from 'node:child_process'

const API = 'http://127.0.0.1:3333'
const MAILPIT = 'http://127.0.0.1:8025'
const ADMIN_EMAIL = 'admin@hodar.local'
const ADMIN_PASSWORD = 'HodarAdmin123!'
const ADMIN_NAME = 'Администратор Hodar'
const MODEL_EXTERNAL_ID = 'hodar-demo-vision'
const PLATFORM_EMAIL = 'admin@admin.ru'
const PLATFORM_PASSWORD = 'test_test'
const PLATFORM_NAME = 'Администратор платформы'
const PLATFORM_ROLE = 'Администратор платформы'

async function api(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  })
  const text = await response.text()
  let body = null
  if (text) {
    try {
      body = JSON.parse(text)
    } catch {
      body = text
    }
  }
  if (!response.ok) {
    const error = new Error(
      `${options.method ?? 'GET'} ${path} -> ${response.status} ${text}`,
    )
    error.status = response.status
    error.body = body
    throw error
  }
  return body
}

function hashPassword(password) {
  const script = `
    import * as argon2 from 'argon2'
    const hash = await argon2.hash(${JSON.stringify(password)}, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    })
    process.stdout.write(hash)
  `
  return execFileSync(
    'docker',
    ['exec', '-i', 'hodar-client', 'node', '--input-type=module'],
    { input: script, encoding: 'utf8' },
  )
}

function clientSql(sql) {
  return execFileSync(
    'docker',
    [
      'exec',
      '-i',
      'hodar-postgres-client',
      'psql',
      '-U',
      'hodar_client',
      '-d',
      'hodar_client',
      '-v',
      'ON_ERROR_STOP=1',
    ],
    { input: sql, encoding: 'utf8' },
  )
}

function ensurePlatformOperator() {
  const hash = hashPassword(PLATFORM_PASSWORD).replaceAll("'", "''")
  const sql = `
    INSERT INTO role (name, description, "isProtected", "organizationId")
    SELECT '${PLATFORM_ROLE}',
           'Управляет клиентами, моделями и лицензиями платформы',
           false,
           manager."organizationId"
    FROM "user" manager
    WHERE manager.email = '${ADMIN_EMAIL}'
      AND NOT EXISTS (
        SELECT 1
        FROM role existing
        WHERE existing.name = '${PLATFORM_ROLE}'
          AND existing."organizationId" = manager."organizationId"
      );

    INSERT INTO "user" (email, "passwordHash", "fullName", "isActive", "organizationId")
    SELECT '${PLATFORM_EMAIL}',
           '${hash}',
           '${PLATFORM_NAME}',
           true,
           manager."organizationId"
    FROM "user" manager
    WHERE manager.email = '${ADMIN_EMAIL}'
    ON CONFLICT (email) DO UPDATE
      SET "passwordHash" = EXCLUDED."passwordHash",
          "fullName" = EXCLUDED."fullName",
          "isActive" = true;

    INSERT INTO user_role ("userId", "roleId")
    SELECT operator.id, platform_role.id
    FROM "user" operator
    JOIN "user" manager ON manager.email = '${ADMIN_EMAIL}'
    JOIN role platform_role
      ON platform_role.name = '${PLATFORM_ROLE}'
     AND platform_role."organizationId" = manager."organizationId"
    WHERE operator.email = '${PLATFORM_EMAIL}'
      AND NOT EXISTS (
        SELECT 1
        FROM user_role link
        WHERE link."userId" = operator.id
          AND link."roleId" = platform_role.id
      );
  `
  clientSql(sql)
}

async function platformLoginWorks() {
  const response = await fetch(`${API}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: PLATFORM_EMAIL,
      password: PLATFORM_PASSWORD,
    }),
  })
  return response.status === 200
}

async function loginWorks() {
  const response = await fetch(`${API}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
    }),
  })
  return response.status === 200
}

function insertModel() {
  const sql = `
    INSERT INTO model_catalog_item (
      id,
      "externalModelId",
      name,
      purpose,
      architecture,
      status,
      description,
      "syncedAt",
      "createdAt",
      "updatedAt"
    )
    VALUES (
      uuid_generate_v4(),
      '${MODEL_EXTERNAL_ID}',
      'Hodar Vision',
      'Контроль нарушений',
      'vision',
      'active',
      'Демо-модель для локального входа',
      NOW(),
      NOW(),
      NOW()
    )
    ON CONFLICT ("externalModelId")
    DO UPDATE SET status = 'active', "updatedAt" = NOW()
    RETURNING id;
  `
  const output = execFileSync(
    'docker',
    [
      'exec',
      '-i',
      'hodar-postgres-platform',
      'psql',
      '-U',
      'hodar_platform',
      '-d',
      'hodar_platform',
      '-v',
      'ON_ERROR_STOP=1',
      '-t',
      '-A',
      '-c',
      sql,
    ],
    { encoding: 'utf8' },
  )
  const modelId = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        line,
      ),
    )

  if (!modelId) {
    throw new Error(`Не удалось прочитать id модели: ${output}`)
  }

  return modelId
}

async function findCustomer() {
  const customers = await api('/api/platform/customers')
  return customers.find((customer) => customer.contactEmail === ADMIN_EMAIL) ?? null
}

async function ensureCustomer() {
  const existing = await findCustomer()
  if (existing) {
    return existing
  }

  return api('/api/platform/customers', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Hodar Demo',
      legalName: 'Hodar Demo',
      contactEmail: ADMIN_EMAIL,
      timezone: 'Europe/Moscow',
      isActive: true,
    }),
  })
}

async function ensurePlan() {
  const plans = await api('/api/platform/license-plans')
  const existing = plans.find((plan) => plan.name === 'Hodar Demo')
  if (existing) {
    return existing
  }

  return api('/api/platform/license-plans', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Hodar Demo',
      description: 'Локальный тариф для входа администратора',
      maxVenues: 10,
      maxEmployeesPerVenue: 50,
      price: 0,
      currency: 'RUB',
      durationDays: 365,
      isActive: true,
    }),
  })
}

async function ensureModelOnPlan(planId, modelId) {
  const check = await api(
    `/api/platform/license-plans/${planId}/models/${modelId}/check`,
  )
  if (check === true || check?.allowed === true) {
    return
  }

  await api(`/api/platform/license-plans/${planId}/models`, {
    method: 'POST',
    body: JSON.stringify({ modelCatalogItemId: modelId }),
  })
}

async function ensureLicense(customerId, planId) {
  const licenses = await api('/api/platform/licenses')
  const existing = licenses.find(
    (license) =>
      license.customer?.id === customerId &&
      license.isActive === true &&
      license.status === 'issued',
  )
  if (existing) {
    return existing
  }

  return api('/api/platform/licenses', {
    method: 'POST',
    body: JSON.stringify({
      customerId,
      licensePlanId: planId,
    }),
  })
}

async function readInvitationToken() {
  const deadline = Date.now() + 15000

  while (Date.now() < deadline) {
    const list = await fetch(`${MAILPIT}/api/v1/messages`).then((response) =>
      response.json(),
    )
    const messages = list.messages ?? []
    const match = messages.find((message) =>
      (message.To ?? []).some(
        (recipient) => recipient.Address?.toLowerCase() === ADMIN_EMAIL,
      ),
    )

    if (match) {
      const full = await fetch(`${MAILPIT}/api/v1/message/${match.ID}`).then(
        (response) => response.json(),
      )
      const text = full.Text ?? ''
      const found = text.match(/[?&]token=([A-Za-z0-9_-]+)/)
      if (found) {
        return found[1]
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 500))
  }

  throw new Error('Приглашение администратора не появилось в Mailpit')
}

async function main() {
  if (await loginWorks()) {
    console.log(`Руководитель организации уже может войти: ${ADMIN_EMAIL}`)
    ensurePlatformOperator()
    console.log(`Администратор платформы: ${PLATFORM_EMAIL}`)
    return
  }

  const modelId = insertModel()
  const customer = await ensureCustomer()
  const plan = await ensurePlan()
  await ensureModelOnPlan(plan.id, modelId)
  await ensureLicense(customer.id, plan.id)

  try {
    await api(`/api/platform/customers/${customer.id}/provision`, {
      method: 'POST',
      body: JSON.stringify({
        managerEmail: ADMIN_EMAIL,
        managerFullName: ADMIN_NAME,
      }),
    })
  } catch (error) {
    if (error.status !== 409) {
      throw error
    }
  }

  if (await loginWorks()) {
    console.log(`Руководитель организации уже активен: ${ADMIN_EMAIL}`)
    ensurePlatformOperator()
    console.log(`Администратор платформы: ${PLATFORM_EMAIL}`)
    return
  }

  const token = await readInvitationToken()
  await api('/api/auth/invitations/accept', {
    method: 'POST',
    body: JSON.stringify({
      token,
      password: ADMIN_PASSWORD,
    }),
  })

  if (!(await loginWorks())) {
    throw new Error('Сид прошёл, но вход руководителя организации не удался')
  }

  ensurePlatformOperator()
  console.log(`Руководитель организации создан: ${ADMIN_EMAIL}`)
  console.log(`Администратор платформы: ${PLATFORM_EMAIL}`)
}

main().catch((error) => {
  console.error(error.message ?? error)
  process.exit(1)
})
