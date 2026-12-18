import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { root } from '../tools/runtime.mjs';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const click = (page, name) => button(page, name).click();

test(
  'link a recurrence, resolve it and process a dispute from a private receipt',
  { timeout: 60000 },
  async (t) => {
    const directory = await mkdtemp(join(tmpdir(), 'civirevia-'));
    const officerCode = randomBytes(18).toString('hex');
    const supervisorCode = randomBytes(18).toString('hex');
    const server = fork(join(root, 'server/start.mjs'), [], {
      env: {
        ...process.env,
        PORT: '0',
        CIVI_HOME: directory,
        CIVI_OFFICER_CODE: officerCode,
        CIVI_SUPERVISOR_CODE: supervisorCode,
      },
    });
    let browser;
    t.after(async () => {
      await browser?.close();
      if (server.connected) {
        const ended = once(server, 'exit');
        server.disconnect();
        await ended;
      }
      await rm(directory, { recursive: true, force: true, maxRetries: 3 });
    });
    const [{ port }] = await once(server, 'message', { signal: AbortSignal.timeout(15000) });
    const base = 'http://127.0.0.1:' + port + '/';
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    const errors = [];
    async function session(width, code) {
      const page = await browser.newPage({ viewport: { width, height: 820 } });
      page.setDefaultTimeout(8000);
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(base);
      if (code) {
        if (code === supervisorCode) await page.getByRole('button', { name: /Supervisor/ }).click();
        await page.getByLabel('Access code').fill(code);
        await page.getByRole('button', { name: /Sign in to/ }).click();
        await page.getByText('Ward hotspots').waitFor();
      }
      return page;
    }
    const officer = await session(1366, officerCode);
    const supervisor = await session(1366, supervisorCode);
    const resident = await session(390);
    const queue = supervisor.locator('nav a[href="#queue"]');
    await queue.click();
    await officer.locator('nav a[href="#intake"]').click();
    await click(officer, 'Try the school gate case');
    await click(officer, 'Never stopped');
    await officer.getByText('Suspected unresolved', { exact: true }).waitFor();
    await click(officer, 'Stopped, then returned');
    await officer.getByText('Possible recurrence', { exact: true }).waitFor();
    await officer.getByLabel('Internal note').fill('Intake memo');
    await click(officer, 'Send to review');
    const receipt = await officer.locator('.ticket code').innerText();
    const uid = receipt.split('.')[0];
    // The review page was open before submission. Only a live update can add the link.
    const item = supervisor.getByRole('link', { name: uid });
    await item.click();
    await supervisor.getByText('Possible recurrence', { exact: true }).waitFor();
    await click(supervisor, 'Approve link');
    async function update(status, message) {
      await supervisor.getByLabel('Next status').selectOption({ label: status });
      await supervisor.getByLabel('Public update').fill(message);
      await supervisor.getByLabel('Internal note').fill('Review memo');
      await click(supervisor, 'Post update');
      await supervisor.locator('.timeline').getByText(message).waitFor();
    }
    await update('In progress', 'Work under way');
    await update('Resolved', 'Pipe repaired');
    await resident.goto(base + '#track');
    await resident.getByLabel('Receipt code').fill(receipt);
    await click(resident, 'Check status');
    await resident.getByText('Pipe repaired').waitFor();
    assert.doesNotMatch(
      await resident.locator('body').innerText(),
      /Intake memo|Review memo|W-041|pakkathula/,
    );
    await click(resident, 'Returned');
    await resident.getByText('Disputed', { exact: true }).first().waitFor();
    await queue.click();
    await item.click();
    await update('Reopened', 'Sending a second crew');
    await click(resident, 'Refresh status');
    await resident.getByText('Sending a second crew').waitFor();

    await resident.locator('a[href="#report"]').click();
    await resident
      .getByLabel('Complaint')
      .fill('குப்பை அள்ளப்படவில்லை. Please collect garbage near the bus stop.');
    await resident.getByLabel('Ward').fill('W10');
    await click(resident, 'Submit petition');
    await click(resident, 'Track status');
    await resident.getByText('Received for review.').waitFor();
    for (const page of [officer, supervisor, resident]) {
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    }
    assert.deepEqual(errors, []);
  },
);
