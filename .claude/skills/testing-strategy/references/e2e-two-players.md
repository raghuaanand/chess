# Two-player Playwright tests

```ts
import { test, expect } from '@playwright/test';

test('spec02/04: challenge, play, resign', async ({ browser }) => {
  const a = await (await browser.newContext({ storageState: 'e2e/.auth/alice.json' })).newPage();
  const b = await (await browser.newContext({ storageState: 'e2e/.auth/bob.json' })).newPage();
  await a.goto('/profile/bob');
  await a.getByRole('button', { name: 'Challenge' }).click();
  await a.getByRole('button', { name: '3 | 2' }).click();
  await a.getByRole('button', { name: 'Send challenge' }).click();
  await expect(b.getByRole('dialog', { name: /challenge from alice/i })).toBeVisible();
  await b.getByRole('button', { name: 'Accept' }).click();
  await expect(a).toHaveURL(/\/game\//); await expect(b).toHaveURL(/\/game\//);
  await playMove(a, 'e2e4');   // helper uses the "Type move" box - stable, no pixel dragging
  await playMove(b, 'e7e5');
  await a.getByRole('button', { name: 'Resign' }).click();
  await a.getByRole('button', { name: 'Confirm' }).click();
  await expect(b.getByText(/won by resignation/i)).toBeVisible();
});
```

Scenarios to keep:
1. Challenge → accept → full short game (Fool's mate) → result + rating change on both.
2. Decline and expire (60 s - use a test config with a 2 s expiry).
3. Disconnect/reconnect: `await bCtx.setOffline(true)`, wait, `setOffline(false)` → same FEN and clocks.
4. Abandonment: close B's page → A gets "Claim win" after the (test-shortened) wait.
5. Timeout with K vs K+B → draw `timeout_vs_insufficient` (start from a FEN via a test-only route).
6. Rated game: no `eval:update` ever reaches either player (listen on the page's socket via a test hook).

Test-only config (shorter timers, FEN start route) is enabled by `E2E=1` and **never** in production builds.
