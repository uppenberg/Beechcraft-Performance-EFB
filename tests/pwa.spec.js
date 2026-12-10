const { test, expect } = require('./support/coverage-test');
const { blockExternalRequests, openApp, waitForAppInitialization, setServerMode } = require('./support/app-helpers');
const catalog = (input, pass, purpose) => ({ annotation: [
  { type: 'catalog-input', description: input },
  { type: 'catalog-pass', description: pass },
  { type: 'catalog-purpose', description: purpose },
] });

test.beforeEach(async ({ browserName, context, request }) => {
  test.skip(browserName !== 'chromium', 'Service-worker lifecycle checks run in Chromium; WebKit covers app UI and calculation compatibility.');
  await setServerMode(request, 'normal');
  await blockExternalRequests(context);
});

async function openSettings(page) {
  const toggle = page.locator('#settings-toggle');
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
}

async function dismissUpdatePrompt(page) {
  const dialog = page.locator('#app-update-dialog');
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await page.locator('#app-update-later').click();
}

async function waitForOfflineReady(page) {
  await expect(page.locator('#offline-data-status')).toContainText(
    /All \d+(?: app and performance)? files are available offline/,
    { timeout: 45_000 }
  );
}

test('offline asset installation downloads the complete current release', async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await waitForOfflineReady(page);
  const snapshot = await page.evaluate(async () => {
    const name = (await caches.keys()).find((item) => item === `be20-efb-v${window.APP_VERSION}`);
    const cache = await caches.open(name);
    return { name, count: (await cache.keys()).length };
  });
  expect(snapshot.name).toBe(`be20-efb-v${await page.evaluate(() => window.APP_VERSION)}`);
  expect(snapshot.count).toBeGreaterThanOrEqual(40);
  await openSettings(page);
  await expect(page.locator('#offline-data-status')).toHaveClass(/is-ready/);
  await expect(page.locator('#offline-data-retry')).toBeEnabled();
});

test('failed workbook download reports failure, enables retry and recovers after reconnecting', async ({ page, request }) => {
  await setServerMode(request, 'fail-workbook');
  await openApp(page, 'SE-LTL');
  await expect(page.locator('#airport-selection-error')).toContainText('Could not initialize the performance calculator');
  await openSettings(page);

  await page.locator('#offline-data-retry').click();
  await expect(page.locator('#offline-data-status')).toHaveClass(/is-error/, { timeout: 30_000 });
  await expect(page.locator('#offline-data-retry')).toBeEnabled();

  await setServerMode(request, 'normal');
  await page.locator('#offline-data-retry').click();
  await waitForOfflineReady(page);
  await expect(page.locator('#offline-app-reload')).toBeVisible();
  await page.locator('#offline-app-reload').click();
  await expect(page.locator('#airport-selection-error')).not.toContainText('Could not initialize');
  await waitForOfflineReady(page);
});

test('installed app starts offline and reconnects for update checks', async ({ page, context }) => {
  const loadedScripts = new Set();
  page.on('request', request => {
    if (request.resourceType() === 'script') loadedScripts.add(request.url());
  });
  await openApp(page, 'SE-RIJ');
  await waitForOfflineReady(page);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  const appScripts = [...loadedScripts].filter(url => new URL(url).origin === new URL(page.url()).origin);
  expect(appScripts.length).toBeGreaterThan(0);
  const uncached = await page.evaluate(async urls => {
    const missing = [];
    for (const url of urls) if (!(await caches.match(url))?.ok) missing.push(url);
    return missing;
  }, appScripts);
  expect(uncached).toEqual([]);

  await context.setOffline(true);
  await page.reload();
  await waitForAppInitialization(page);
  await expect(page.locator('#global-registration')).toHaveValue('SE-RIJ');
  await page.getByRole('button', { name: 'Take-off', exact: true }).click();
  await expect(page.locator('#c56x-takeoff-performance')).toBeVisible();
  await expect(page.locator('#c56x-tora-status')).toContainText('Not available');

  await context.setOffline(false);
  await openSettings(page);
  await page.locator('#check-updates-button').click();
  await expect(page.locator('#update-status')).toContainText('already up to date', { timeout: 30_000 });
});

test('service worker update can be detected, installed and activated', async ({ page, request }) => {
  await openApp(page, 'SE-LTL');
  await waitForOfflineReady(page);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await openSettings(page);
  const oldVersion = await page.evaluate(() => window.APP_VERSION);
  await expect(page.locator('#app-version')).toHaveText(`v${oldVersion}`);

  const { updateMarker } = await setServerMode(request, 'updated');
  await page.getByRole('button', { name: 'Check for app updates' }).click();
  await dismissUpdatePrompt(page);
  await openSettings(page);
  // Deferring the update keeps the installed release active and displayed.
  await expect(page.locator('#app-version')).toHaveText(`v${oldVersion}`);
  await expect.poll(() => page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return Boolean(registration.waiting);
  }), { timeout: 30_000 }).toBe(true);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 45_000 }),
    page.getByRole('button', { name: 'Install app update' }).click(),
  ]);
  await waitForAppInitialization(page);
  await expect(page.locator('#global-registration')).toHaveValue('SE-LTL');
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await waitForOfflineReady(page);
  await openSettings(page);
  await expect(page.locator('#app-version')).toHaveText(`vtest-release-${updateMarker}`);
});

test('version.js selects a new cache while the old app shell remains active until update', async ({ page, request }) => {
  await openApp(page, 'SE-LTL');
  await waitForOfflineReady(page);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  const oldVersion = await page.evaluate(() => window.APP_VERSION);
  const { updateMarker } = await setServerMode(request, 'updated');
  await page.reload();
  await waitForAppInitialization(page);
  await expect(page.locator('#app-update-dialog')).toBeVisible({ timeout: 30_000 });
  expect(await page.evaluate(() => ({
    version: window.APP_VERSION,
    html: document.querySelector('meta[name="test-release"]')?.content || null,
    script: window.__testRelease || null,
  }))).toEqual({ version: `test-release-${updateMarker}`, html: null, script: null });
  expect(await page.evaluate(() => window.APP_VERSION)).not.toBe(oldVersion);

  await expect.poll(() => page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration.update();
    return Boolean(registration.waiting);
  }), { timeout: 30_000 }).toBe(true);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 45_000 }),
    page.locator('#app-update-install').click(),
  ]);
  await expect.poll(() => page.evaluate(() => ({
    version: window.APP_VERSION,
    html: document.querySelector('meta[name="test-release"]')?.content || null,
    script: window.__testRelease || null,
  })), { timeout: 30_000 }).toEqual({ version: `test-release-${updateMarker}`, html: String(updateMarker), script: updateMarker });
});

test('a forced update moves other open tabs to the same versioned release', async ({ page, context, request }) => {
  await openApp(page, 'SE-LTL');
  await waitForOfflineReady(page);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  const second = await context.newPage();
  await second.goto('/');
  await expect(second.locator('main')).toBeVisible();
  const { updateMarker } = await setServerMode(request, 'updated');
  await page.reload();
  await waitForAppInitialization(page);
  await expect.poll(() => page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration.update();
    return Boolean(registration.waiting);
  }), { timeout: 30_000 }).toBe(true);
  // Activating the worker makes every already-controlled tab reload. Wait for
  // the second tab's navigation before evaluating its new document context.
  const secondReload = second.waitForEvent('load', { timeout: 30_000 });
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    BeechcraftApp.offline.activateAppUpdate(registration.waiting);
  });
  await secondReload;
  await expect.poll(() => second.evaluate(() => ({
    version: window.APP_VERSION,
    html: document.querySelector('meta[name="test-release"]')?.content || null,
    script: window.__testRelease || null,
  })), { timeout: 30_000 }).toEqual({ version: `test-release-${updateMarker}`, html: String(updateMarker), script: updateMarker });
  await expect(second.locator('main')).toBeVisible();
});

test('a failed update retains the previously usable offline snapshot', async ({ page, request, context }) => {
  await openApp(page, 'SE-LTL');
  await waitForOfflineReady(page);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  const oldVersion = await page.evaluate(() => window.APP_VERSION);
  await setServerMode(request, 'updated-broken');
  const installationState = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Update install timed out')), 30000);
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' || worker.state === 'redundant') {
            clearTimeout(timer);
            resolve(worker.state);
          }
        });
      }, { once: true });
      registration.update().catch(reject);
    });
  });
  expect(installationState).toBe('redundant');
  await context.setOffline(true);
  await page.reload();
  await waitForAppInitialization(page);
  expect(await page.evaluate(() => window.APP_VERSION)).toBe(oldVersion);
  await expect(page.locator('main')).toBeVisible();
  await waitForOfflineReady(page);
});

test('offline repair downloads a missing file into the selected release cache', async ({ page }) => {
  await openApp(page, 'SE-LTL');
  await waitForOfflineReady(page);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  const result = await page.evaluate(async () => {
    const names = await caches.keys();
    const cache = await caches.open(names.find((name) => name.startsWith('be20-efb-v')));
    await cache.delete(new URL('./js/app.js', location.href));
    return BeechcraftApp.offline.requestOfflineDataWorkerMessage('RETRY_OFFLINE_DATA');
  });
  expect(result.ready).toBe(true);
  expect(result.missing).toEqual([]);
});

test('a missing cached file can be repaired from the current server release', async ({ page, request }) => {
  await openApp(page, 'SE-LTL');
  await waitForOfflineReady(page);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  const file = './js/performance-limits.js';
  const removeAndFetch = () => page.evaluate(async (asset) => {
    const name = (await caches.keys()).find((item) => item.startsWith('be20-efb-v'));
    const cache = await caches.open(name);
    const url = new URL(asset, location.href);
    await cache.delete(url);
    const response = await fetch(url);
    return { status: response.status, cached: Boolean(await cache.match(url)) };
  }, file);
  expect(await removeAndFetch()).toEqual({ status: 200, cached: true });

  // An old release must not cache files from a newer release.
  await setServerMode(request, 'updated');
  const changedFile = await page.evaluate(async () => {
    const name = (await caches.keys()).find((item) => item.startsWith('be20-efb-v'));
    const cache = await caches.open(name);
    const url = new URL('./js/app.js', location.href);
    await cache.delete(url);
    const response = await fetch(url);
    return { status: response.status, cached: Boolean(await cache.match(url)) };
  });
  expect(changedFile).toEqual({ status: 503, cached: false });
  const repair = await page.evaluate(() => BeechcraftApp.offline.requestOfflineDataWorkerMessage('RETRY_OFFLINE_DATA'));
  expect(repair.ready).toBe(false);
  expect(repair.error).toContain('Update the app');
  await openSettings(page);
  await page.locator('#offline-data-retry').click();
  await expect(page.locator('#offline-data-status')).toContainText('Update the app');
});

test('offline repair rejects files if the release changes during download', catalog('A missing cached asset and a server release change during download.', 'Repair fails and does not cache the downloaded asset.', 'Prevent mixed release snapshots.'), async ({ page, request }) => {
  await openApp(page, 'SE-LTL');
  await waitForOfflineReady(page);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await page.evaluate(async () => {
    const cache = await caches.open(`be20-efb-v${window.APP_VERSION}`);
    await cache.delete(new URL('./js/performance-limits.js', location.href));
  });
  await setServerMode(request, 'update-on-asset');
  const result = await page.evaluate(async () => {
    const repair = await BeechcraftApp.offline.requestOfflineDataWorkerMessage('RETRY_OFFLINE_DATA');
    const cache = await caches.open(`be20-efb-v${window.APP_VERSION}`);
    return { repair, cached: Boolean(await cache.match(new URL('./js/performance-limits.js', location.href))) };
  });
  expect(result.repair.ready).toBe(false);
  expect(result.repair.error).toContain('Update the app');
  expect(result.cached).toBe(false);
});

test('offline repair preserves cached files when the server version cannot be checked', catalog('A missing asset and an unavailable server version.', 'Repair fails, the asset stays missing and existing cached files remain.', 'Verify fail-closed offline recovery.'), async ({ page, request }) => {
  await openApp(page, 'SE-LTL');
  await waitForOfflineReady(page);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await page.evaluate(async () => {
    const cache = await caches.open(`be20-efb-v${window.APP_VERSION}`);
    await cache.delete(new URL('./js/performance-limits.js', location.href));
  });
  await setServerMode(request, 'offline');
  const result = await page.evaluate(async () => {
    const repair = await BeechcraftApp.offline.requestOfflineDataWorkerMessage('RETRY_OFFLINE_DATA');
    const cache = await caches.open(`be20-efb-v${window.APP_VERSION}`);
    return {
      repair,
      missingCached: Boolean(await cache.match(new URL('./js/performance-limits.js', location.href))),
      existingCached: Boolean(await cache.match(new URL('./index.html', location.href))),
    };
  });
  expect(result.repair.error).toContain('Could not verify');
  expect(result.missingCached).toBe(false);
  expect(result.existingCached).toBe(true);
});

for (const path of ['repair', 'fetch']) {
  test(`release change during response body blocks ${path}`, catalog('A missing cached asset whose response streams across a release change.', 'The old cache remains missing the asset and the request fails.', 'Verify the post-download version check waits for the full body.'), async ({ page, request }) => {
    await openApp(page, 'SE-LTL');
    await waitForOfflineReady(page);
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
    await page.evaluate(async () => {
      const cache = await caches.open(`be20-efb-v${window.APP_VERSION}`);
      await cache.delete(new URL('./js/performance-limits.js', location.href));
    });
    await setServerMode(request, 'update-during-body');
    const result = await page.evaluate(async (method) => {
      const url = new URL('./js/performance-limits.js', location.href);
      const outcome = method === 'repair'
        ? await BeechcraftApp.offline.requestOfflineDataWorkerMessage('RETRY_OFFLINE_DATA')
        : { status: (await fetch(url)).status };
      const cache = await caches.open(`be20-efb-v${window.APP_VERSION}`);
      return { outcome, cached: Boolean(await cache.match(url)) };
    }, path);
    expect(result.cached).toBe(false);
    if (path === 'repair') expect(result.outcome.error).toContain('Update the app');
    else expect(result.outcome.status).toBe(503);
  });
}

test('partial cache write failure recovers by installing a complete new release', catalog(
  'An installed release with two missing files and a simulated quota failure on one cache write.',
  'Repair reports missing data, preserves the usable old release, and a complete new release starts offline.',
  'Verify recovery to a new snapshot after a partial storage failure.'
), async ({ page, request, context }) => {
  await setServerMode(request, 'cache-write-fault');
  await openApp(page, 'SE-LTL');
  await waitForOfflineReady(page);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  const oldVersion = await page.evaluate(() => window.APP_VERSION);
  await page.evaluate(async () => {
    const cache = await caches.open(`be20-efb-v${window.APP_VERSION}`);
    await Promise.all(['./js/performance-limits.js', './js/performance-inputs.js']
      .map((file) => cache.delete(new URL(file, location.href))));
    await new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = resolve;
      navigator.serviceWorker.controller.postMessage({ type: 'TEST_CACHE_WRITE_FAULT', enabled: true }, [channel.port2]);
    });
  });
  const partial = await page.evaluate(async () => {
    const result = await BeechcraftApp.offline.requestOfflineDataWorkerMessage('RETRY_OFFLINE_DATA');
    const cache = await caches.open(`be20-efb-v${window.APP_VERSION}`);
    return { result, written: Boolean(await cache.match(new URL('./js/performance-inputs.js', location.href))),
      missing: !(await cache.match(new URL('./js/performance-limits.js', location.href))) };
  });
  expect(partial.result.ready).toBe(false);
  expect(partial.result.missing).toContain('./js/performance-limits.js');
  expect(partial.written).toBe(true);
  expect(partial.missing).toBe(true);
  await expect(page.locator('main')).toBeVisible();
  await openSettings(page);
  await page.locator('#offline-data-retry').click();
  await expect(page.locator('#offline-data-status')).toContainText('Free device storage');

  const { updateMarker } = await setServerMode(request, 'updated');
  await expect.poll(() => page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration.update();
    return Boolean(registration.waiting);
  }), { timeout: 30_000 }).toBe(true);
  // Inspect the waiting release using its server-issued version, before activation.
  const cacheState = await page.evaluate(async ({ oldVersion, updateMarker }) => {
    const oldCache = await caches.open(`be20-efb-v${oldVersion}`);
    const newCache = await caches.open(`be20-efb-vtest-release-${updateMarker}`);
    return { oldAvailable: Boolean(await oldCache.match(new URL('./index.html', location.href))),
      newComplete: Boolean(await newCache.match(new URL('./js/performance-limits.js', location.href))) &&
        Boolean(await newCache.match(new URL('./js/performance-inputs.js', location.href))) };
  }, { oldVersion, updateMarker });
  expect(cacheState).toEqual({ oldAvailable: true, newComplete: true });
  const waitingReadiness = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = (event) => resolve(event.data);
      registration.waiting.postMessage({ type: 'CHECK_OFFLINE_DATA' }, [channel.port2]);
    });
  });
  expect(waitingReadiness.ready).toBe(true);
  expect(waitingReadiness.missing).toEqual([]);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
    page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      BeechcraftApp.offline.activateAppUpdate(registration.waiting);
    }),
  ]);
  await waitForAppInitialization(page);
  await waitForOfflineReady(page);
  await context.setOffline(true);
  await page.reload();
  await waitForAppInitialization(page);
  await expect(page.locator('main')).toBeVisible();
  await waitForOfflineReady(page);
});
