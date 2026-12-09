import { expect, test, type Page } from '@playwright/test'

async function register(page: Page) {
  await page.goto('/register')
  await page.getByLabel('Имя').fill('Тест профиля')
  await page
    .getByLabel('Email')
    .fill(`e2e-profile-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`)
  await page.getByLabel('Пароль', { exact: true }).fill('coursework-e2e-password')
  await page.getByLabel('Повторите пароль').fill('coursework-e2e-password')
  await page.getByRole('button', { name: 'Создать аккаунт' }).click()
  await expect(page).toHaveURL('/')
}

test('профиль показывает статистику и не включает напоминания без Telegram', async ({ page }) => {
  await register(page)
  await page.getByRole('link', { name: 'Личный кабинет', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Тест профиля', exact: true })).toBeVisible()
  await expect(page.getByText('Слов в словаре', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'История тестирования' })).toBeVisible()
  await page.getByLabel('Присылать напоминания в Telegram').check()
  await page.getByRole('button', { name: 'Сохранить напоминания' }).click()
  await expect(page.getByRole('alert')).toContainText('Сначала подключите Telegram')
})

test('тест сохраняет черновик, результат и применённый уровень', async ({ page }) => {
  await register(page)
  await page.goto('/placement')
  await page.getByRole('button', { name: 'Начать тест', exact: true }).click()
  await expect(page).toHaveURL(/placement\?attempt=\d+/)
  await page.getByRole('radio').first().check()
  await page.reload()
  await expect(page.getByRole('radio').first()).toBeChecked()
  for (let index = 0; index < 24; index++) {
    await page.getByRole('radio').first().check()
    await page
      .getByRole('button', {
        name: index === 23 ? 'Завершить тест' : 'Следующий вопрос',
        exact: true,
      })
      .click()
  }
  await expect(page.getByRole('heading', { name: 'Ваш результат', exact: true })).toBeVisible()
  await page.getByRole('button', { name: /^Сохранить уровень / }).click()
  await expect(page.getByRole('button', { name: 'Уровень уже сохранён' })).toBeDisabled()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Ваш результат', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Уровень уже сохранён' })).toBeDisabled()
  await page.getByRole('link', { name: '← Личный кабинет', exact: true }).click()
  await expect(page.getByText('Результат применён', { exact: false })).toBeVisible()
})

test('ученик сохраняет имя и аватарку в своём профиле', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: 'dark' })
  await register(page)
  await page.getByRole('link', { name: 'Личный кабинет', exact: true }).click()
  await page.getByRole('button', { name: 'Редактировать профиль' }).click()
  await page.getByLabel('Имя', { exact: true }).fill('Лена')
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aVCsAAAAASUVORK5CYII=',
    'base64',
  )
  await page
    .getByLabel('Фотография профиля')
    .setInputFiles({ name: 'avatar.png', mimeType: 'image/png', buffer: png })
  await expect(page.getByRole('img', { name: 'Фото профиля' })).toHaveAttribute('src', /^blob:/)
  await page.getByRole('button', { name: 'Сохранить изменения' }).click()
  await expect(page.getByRole('status')).toContainText('Профиль сохранён')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Лена', exact: true })).toBeVisible()
  const avatar = page.getByRole('img', { name: 'Фото профиля' })
  await expect(avatar).toHaveAttribute('src', /^data:image\/jpeg;base64,/)
  await expect(avatar).toHaveJSProperty('naturalWidth', 1)
  await page.getByRole('button', { name: 'Редактировать профиль' }).click()
  await page.getByLabel('Имя', { exact: true }).fill('Черновик')
  await page.getByRole('button', { name: 'Отмена' }).click()
  await page.getByRole('link', { name: 'Курс', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Привет, Лена!' })).toBeVisible()
})
