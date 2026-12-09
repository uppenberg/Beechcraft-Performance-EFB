const { test, expect } = require('./support/coverage-test');
const { blockExternalRequests, openApp, setServerMode } = require('./support/app-helpers');

test.use({ serviceWorkers: 'block' });

test('all declared UI action names resolve to registered handlers', async ({ page, context, request }) => {
  await setServerMode(request, 'normal');
  await blockExternalRequests(context);
  await openApp(page);
  const bindings = await page.evaluate(async () => {
    const { uiActions } = await import('/js/app.js');
    const declared = new Set();
    for (const element of document.querySelectorAll('*')) {
      for (const attribute of element.attributes) {
        if (!attribute.name.startsWith('data-action-')) continue;
        for (const descriptor of attribute.value.split(';')) {
          const name = descriptor.trim().split(':')[0];
          if (name) declared.add(name);
        }
      }
    }
    return {
      count: declared.size,
      unresolved: [...declared].filter(name => !Object.hasOwn(uiActions, name) || typeof uiActions[name] !== 'function'),
    };
  });
  expect(bindings.count).toBeGreaterThan(0);
  expect(bindings.unresolved).toEqual([]);
});

test('flight weather inputs expose accessible names and units in both phases', {
  annotation: [
    { type: 'catalog-input', description: 'Take-off and Landing weather controls.' },
    { type: 'catalog-pass', description: 'Wind direction, wind speed, OAT and QNH have accessible names with their units.' },
    { type: 'catalog-purpose', description: 'Protect the visible and programmatic weather labels against regression.' },
  ],
}, async ({ page, context, request }) => {
  await setServerMode(request, 'normal');
  await blockExternalRequests(context);
  await openApp(page);
  for (const [phase, prefix] of [['Take-off', 'to'], ['Landing', 'ldg']]) {
    await page.getByRole('button', { name: phase, exact: true }).click();
    for (const [field, name] of [
      ['wind-dir', 'Wind Direction (°):'], ['wind-spd', 'Wind Speed (kt):'],
      ['oat', 'OAT (°C):'], ['qnh', 'QNH (hPa):'],
    ]) {
      await expect(page.locator(`#${prefix}-${field}`)).toHaveAccessibleName(name);
    }
  }
});
