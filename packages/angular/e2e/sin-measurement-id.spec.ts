import { expect, test } from '@playwright/test';
import { setupPage } from './support';

// Con gaMeasurementId vacío (configuración "development") aceptar no carga nada de Google (SPEC 02, P4).
test('sin Measurement ID: aceptar no genera requests a Google', async ({ page }) => {
  const net = await setupPage(page);
  await page.goto('/#/auth/login');
  await page.locator('.cookie-consent .cookie-consent-accept').click();
  await expect(page.locator('.cookie-consent')).toBeHidden();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1000);

  expect(net.googleRequests()).toEqual([]);
  expect(await page.evaluate(() => typeof (window as unknown as { dataLayer?: unknown }).dataLayer)).toBe('undefined');
});
