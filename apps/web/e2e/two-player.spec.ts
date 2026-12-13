import { expect, test, type Page } from '@playwright/test'

/**
 * Spec 02 + 04 + 06 happy path: two people sign up, become friends, play a casual 3+2 game from a
 * challenge pop-up (Fool's mate, by clicking squares), both see the result, and the review completes.
 */
const stamp = Date.now().toString(36)
const alice = { username: `al_${stamp}`.slice(0, 20), email: `al_${stamp}@example.test`, password: 'correct-horse-battery-9' }
const bob = { username: `bo_${stamp}`.slice(0, 20), email: `bo_${stamp}@example.test`, password: 'correct-horse-battery-9' }

async function signUp(page: Page, u: typeof alice) {
  await page.goto('/signup')
  await page.getByLabel('Username').fill(u.username)
  await expect(page.getByText('Available')).toBeVisible() // wait for the username check
  await page.getByLabel('Email').fill(u.email)
  await page.getByLabel('Password').fill(u.password)
  await page.getByRole('button', { name: 'Sign up' }).click()
  await page.waitForURL('**/onboarding')
  await page.getByRole('button', { name: /Skip for now/ }).click()
  await page.waitForURL((url) => url.pathname === '/')
}

async function click(page: Page, from: string, to: string) {
  await page.locator(`[data-square="${from}"]`).click()
  await page.locator(`[data-square="${to}"]`).click()
}

test('friends play a casual game from a challenge and both see the result and review', async ({ browser }) => {
  const ctxA = await browser.newContext()
  const ctxB = await browser.newContext()
  const a = await ctxA.newPage()
  const b = await ctxB.newPage()

  await signUp(a, alice)
  await signUp(b, bob)

  // Become friends: Alice sends a request from Bob's profile, Bob accepts from Alice's.
  await a.goto(`/u/${bob.username}`)
  await a.getByRole('button', { name: 'Add friend' }).click()
  await expect(a.getByRole('button', { name: 'Request sent' })).toBeVisible()
  await b.goto(`/u/${alice.username}`)
  await b.getByRole('button', { name: 'Accept friend request' }).click()
  await expect(b.getByRole('button', { name: 'Friends' })).toBeVisible()

  // Alice challenges Bob: casual 3+2, Alice plays White.
  await b.goto('/')
  await a.goto(`/u/${bob.username}`)
  await a.getByRole('button', { name: 'Challenge' }).click()
  const dialog = a.getByRole('dialog')
  await dialog.getByRole('radio', { name: '3|2' }).click()
  await dialog.getByRole('radio', { name: 'White' }).click()
  await dialog.getByRole('switch', { name: 'Rated' }).click()
  await expect(dialog.getByRole('switch', { name: 'Rated' })).toHaveAttribute('aria-checked', 'false')
  await dialog.getByRole('button', { name: /Send challenge/ }).click()

  // Bob gets the pop-up and accepts; both land on the game.
  const popup = b.getByRole('alertdialog', { name: `Challenge from ${alice.username}` })
  await expect(popup).toBeVisible()
  await expect(popup).toContainText('Casual')
  await popup.getByRole('button', { name: 'Accept' }).click()
  await b.waitForURL('**/game/*')
  await a.waitForURL('**/game/*')
  expect(new URL(a.url()).pathname).toBe(new URL(b.url()).pathname)
  await expect(a.locator('[data-square="e2"]')).toBeVisible()
  await expect(b.locator('[data-square="e7"]')).toBeVisible()

  // Fool's mate.
  await click(a, 'f2', 'f3')
  await expect(b.getByRole('list', { name: 'Moves' })).toContainText('f3')
  await click(b, 'e7', 'e5')
  await expect(a.getByRole('list', { name: 'Moves' })).toContainText('e5')
  await click(a, 'g2', 'g4')
  await expect(b.getByRole('list', { name: 'Moves' })).toContainText('g4')
  await click(b, 'd8', 'h4')

  await expect(b.getByTestId('result-headline')).toHaveText('You won')
  await expect(a.getByTestId('result-headline')).toHaveText('You lost')
  await expect(a.getByRole('dialog')).toContainText('by checkmate')

  // The analysis worker reviews the game; the button turns on and the review page shows accuracy.
  const reviewLink = a.getByRole('dialog').getByTestId('review-link')
  await expect(reviewLink).toBeVisible({ timeout: 120_000 })
  await reviewLink.click()
  await a.waitForURL('**/review/*')
  await expect(a.getByTestId('review-summary')).toBeVisible({ timeout: 30_000 })
  await expect(a.getByRole('list', { name: 'Moves' })).toContainText('Qh4#')

  await ctxA.close()
  await ctxB.close()
})
