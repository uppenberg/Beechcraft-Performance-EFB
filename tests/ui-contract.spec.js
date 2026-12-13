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

test('Take-off and Landing setup controls expose accessible names', {
  annotation: [
    { type: 'catalog-input', description: 'Take-off and Landing setup controls across BE20, C56X and B190 registrations.' },
    { type: 'catalog-pass', description: 'Runway, intersection, mass and setup controls have descriptive accessible names.' },
    { type: 'catalog-purpose', description: 'Make aircraft performance setup controls usable with assistive technology.' },
  ],
}, async ({ page, context, request }) => {
  await setServerMode(request, 'normal');
  await blockExternalRequests(context);
  for (const registration of ['SE-LTL', 'SE-KVL', 'SE-MHU', 'SE-RIJ']) {
    await openApp(page, registration);
    for (const [phase, controls] of [
      ['Take-off', [
        ['to-airport-rwy', 'Runway (RWY)'], ['to-airport-intersection', 'Runway intersection'],
        ['to-mass', 'Take-off mass (lbs)'], ['to-flaps', 'Take-off flaps setting'],
        ['to-anti-ice', 'Engine anti-ice'], ['to-reversers', 'Thrust reversers'],
        ['to-rwcc', 'Runway Condition Code (RCC)'],
        ['to-deice', 'Type II/III/IV deice fluid applied'], ['to-technique', 'Take-off technique'],
      ]],
      ['Landing', [
        ['ldg-airport-rwy', 'Runway (RWY)'], ['ldg-mass', 'Landing mass (lbs)'],
        ['ldg-flaps', 'Landing flaps setting'], ['ldg-anti-ice', 'Engine anti-ice'],
        ['ldg-reversers', 'Thrust reversers'], ['ldg-rwcc', 'Runway Condition Code (RCC)'],
      ]],
    ]) {
      if (phase === 'Take-off') await page.getByRole('button', { name: phase, exact: true }).click();
      else await page.locator('#landing-tab-button').click();
      for (const [id, name] of controls) {
        const control = page.locator(`#${id}`);
        if (await control.isVisible()) {
          await expect(control).toHaveAccessibleName(name);
        } else {
          const label = await control.evaluate((element) => ({
            associated: [...element.labels].some((item) => item.htmlFor === element.id),
            text: element.labels[0]?.textContent.trim(),
          }));
          expect(label).toEqual({ associated: true, text: name });
        }
      }
      if (phase === 'Take-off') {
        const antiIce = page.locator('#to-anti-ice');
        await antiIce.focus();
        await page.keyboard.press('Home');
        await page.keyboard.press('ArrowDown');
        await expect(antiIce).toHaveValue('ON');
      }
    }
  }
});
