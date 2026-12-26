'use strict';

// Loads save-dialog.html and options.html in headless Chromium with a fake
// WebExtension API (see helpers.js).

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { encryptedCredentials, pageInitScript, fileUrl, readMessages, makeGetMessage } = require('./helpers');

const de = makeGetMessage(readMessages('de'));
const en = makeGetMessage(readMessages('en'));

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

async function openPage(file, lang, store) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e));
  await page.addInitScript(pageInitScript(lang, store));
  page.assertNoErrors = () => assert.deepEqual(errors, []);
  return page;
}

// A Nextcloud answers below /index.php/apps/merlin only.
const nextcloudOnly = r => (r.request().url().includes('/index.php/apps/merlin/')
  ? r.fulfill({ json: { backend: 'nextcloud' } })
  : r.fulfill({ status: 404, body: '' }));

const TAGS = [
  { id: 1, name: 'Technik', parentId: null }, { id: 2, name: 'Linux', parentId: 1 },
  { id: 3, name: 'Kernel', parentId: 2 }, { id: 4, name: 'News', parentId: null },
  { id: 5, name: 'Österreich', parentId: 4 },
];

test('save dialog: tag tree, filter while typing, selection rules', async () => {
  const creds = await encryptedCredentials({ nextcloudUrl: 'https://cloud.example.com', username: 'u', appPassword: 'p', backendKind: 'nextcloud' });
  const page = await openPage('save-dialog.html', 'de', {
    ...creds, _merlinPendingSave_abc: { url: 'https://example.org/article', tabId: 1, isPage: false, windowId: 9 },
  });
  let auth = null;
  await page.route('https://cloud.example.com/**', r => {
    auth = r.request().headers().authorization;
    r.fulfill({ json: TAGS });
  });
  await page.goto(fileUrl('save-dialog.html') + '?id=abc');
  await page.waitForSelector('.tag-row');

  assert.equal(auth, `Basic ${Buffer.from('u:p').toString('base64')}`);
  assert.equal(await page.textContent('#urlDisplay'), 'https://example.org/article');
  const visible = () => page.$$eval('.tag-row:not([hidden]) .tag-name', els => els.map(e => e.textContent));
  const selected = () => page.$$eval('.tag-row.selected .tag-name', els => els.map(e => e.textContent));
  assert.deepEqual(await visible(), ['News', 'Österreich', 'Technik', 'Linux', 'Kernel']);

  // Only the text after the last comma filters; parents stay as dimmed context.
  await page.fill('#tagsInput', 'neu, kern');
  assert.deepEqual(await visible(), ['Technik', 'Linux', 'Kernel']);
  assert.equal(await page.$$eval('.tag-row.context-only:not([hidden])', e => e.length), 2);
  await page.fill('#tagsInput', 'oster');
  assert.deepEqual(await visible(), ['News', 'Österreich']);
  await page.fill('#tagsInput', 'zzz');
  assert.equal(await page.textContent('.tags-no-match'), de('saveDialog_noMatchingTags'));
  assert.equal(await page.isVisible('.tags-no-match'), true);

  // Picking a filtered tag replaces the typed fragment and selects its parents.
  await page.fill('#tagsInput', 'neu, kern');
  await page.click('.tag-row:has-text("Kernel")');
  assert.equal(await page.inputValue('#tagsInput'), 'neu, ');
  assert.deepEqual(await selected(), ['Technik', 'Linux', 'Kernel']);

  // Deselecting a tag also deselects its sub-tags.
  await page.click('.tag-row:has-text("Linux")');
  assert.deepEqual(await selected(), ['Technik']);

  await page.click('.tag-row:has-text("Kernel")');
  await page.focus('#tagsInput');
  await page.keyboard.press('Enter');
  const sent = await page.evaluate(() => window.__sent);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].type, 'merlin:saveWithTags');
  assert.equal(sent[0].saveId, 'abc');
  assert.deepEqual([...sent[0].tags].sort(), ['Kernel', 'Linux', 'Technik', 'neu']);
  page.assertNoErrors();
  await page.close();
});

test('options: https:// is fixed in front of the URL, login flow starts', async () => {
  const page = await openPage('options.html', 'de', {});
  let loginUrl = null;
  await page.route('**/api/capabilities', nextcloudOnly);
  await page.route('**/login/v2', r => {
    loginUrl = r.request().url();
    r.fulfill({ json: { login: 'https://cloud.example.com/login/v2/flow/x', poll: { token: 'tok', endpoint: 'https://cloud.example.com/login/v2/poll' } } });
  });
  await page.goto(fileUrl('options.html'));
  await page.waitForFunction(t => document.getElementById('statusText').textContent === t, de('options_welcomeStandalone'));
  assert.equal(await page.textContent('.url-input span'), 'https://');

  // A pasted scheme is dropped: https:// already stands in front of the field.
  await page.fill('#nextcloudUrl', 'http://cloud.example.com/');
  assert.equal(await page.inputValue('#nextcloudUrl'), 'cloud.example.com/');
  await page.click('#loginFlowBtn');
  await page.waitForFunction(() => window.__sent.length > 0);
  assert.equal(loginUrl, 'https://cloud.example.com/index.php/login/v2');
  const sent = await page.evaluate(() => window.__sent[0]);
  assert.equal(sent.type, 'merlin:startLoginPoll');
  assert.equal(sent.serverUrl, 'https://cloud.example.com');
  assert.deepEqual(await page.evaluate(() => window.__perm[0]), { origins: ['https://cloud.example.com/*'] });
  page.assertNoErrors();
  await page.close();
});

test('options: the server type is detected, nothing to choose', async () => {
  const page = await openPage('options.html', 'en', {});
  let loginUrl = null;
  await page.route('https://srv.example.com/**', r => {
    const { pathname } = new URL(r.request().url());
    if (pathname === '/merlin/api/capabilities') return r.fulfill({ json: { backend: 'standalone' } });
    if (pathname === '/merlin/login/v2') {
      loginUrl = r.request().url();
      return r.fulfill({ json: { login: 'https://srv.example.com/x', poll: { token: 't', endpoint: 'https://srv.example.com/merlin/login/v2/poll' } } });
    }
    return r.fulfill({ status: 404, body: '' });
  });
  await page.goto(fileUrl('options.html'));
  await page.waitForFunction(() => document.getElementById('nextcloudUrl').value === '');
  assert.equal(await page.$$eval('input[type="radio"]', e => e.length), 0);

  await page.fill('#nextcloudUrl', 'srv.example.com/merlin/');
  await page.press('#nextcloudUrl', 'Enter');
  await page.waitForFunction(() => window.__sent.length > 0);
  assert.equal(loginUrl, 'https://srv.example.com/merlin/login/v2');
  assert.equal(await page.evaluate(() => window.__sent[0].backendKind), 'standalone');
  page.assertNoErrors();
  await page.close();
});

test('options: an address without a Merlin server is reported', async () => {
  const page = await openPage('options.html', 'en', {});
  await page.route('https://www.example.com/**', r => r.fulfill({ status: 404, body: '' }));
  await page.goto(fileUrl('options.html'));
  await page.waitForFunction(() => document.getElementById('nextcloudUrl').value === '');
  await page.fill('#nextcloudUrl', 'www.example.com');
  await page.click('#loginFlowBtn');
  await page.waitForFunction(t => document.getElementById('statusText').textContent === t, en('options_noMerlinServer'));
  assert.equal(await page.evaluate(() => window.__sent.length), 0);
  await page.close();
});

test('options: login response with a poll endpoint on another origin is rejected', async () => {
  const page = await openPage('options.html', 'en', {});
  await page.route('**/api/capabilities', nextcloudOnly);
  await page.route('**/login/v2', r => r.fulfill({ json: { login: 'https://evil.example/x', poll: { token: 't', endpoint: 'https://evil.example/poll' } } }));
  await page.goto(fileUrl('options.html'));
  await page.waitForFunction(() => document.getElementById('nextcloudUrl').value === '');
  await page.fill('#nextcloudUrl', 'https://cloud.example.com');
  await page.click('#loginFlowBtn');
  await page.waitForFunction(t => document.getElementById('statusText').textContent === t, en('options_loginInvalidResponse'));
  assert.equal(await page.evaluate(() => window.__sent.length), 0);
  await page.close();
});

test('options: logged in shows only the red log out button', async () => {
  const creds = await encryptedCredentials({ nextcloudUrl: 'https://cloud.example.com', username: 'u', appPassword: 'p', backendKind: 'nextcloud' });
  const page = await openPage('options.html', 'en', creds);
  // The reminder sync talks to the server; here it has no reminders API.
  await page.route(/^https:\/\//, r => r.fulfill({ status: 404, body: '' }));
  await page.goto(fileUrl('options.html'));
  await page.waitForFunction(() => document.getElementById('nextcloudUrl').value === 'cloud.example.com');
  const label = () => page.textContent('#loginFlowBtn span');
  assert.equal(await label(), en('options_logoutButtonShort'));
  assert.equal(await page.$$eval('button', e => e.length), 1);
  assert.equal(await page.$eval('#nextcloudUrl', e => e.readOnly), true);

  await page.click('#loginFlowBtn');
  await page.waitForFunction(t => document.getElementById('statusText').textContent === t, en('options_loggedOutWelcomeStandalone'));
  assert.equal(await label(), en('options_loginButtonStandalone'));
  assert.equal(await page.$eval('#nextcloudUrl', e => e.readOnly), false);
  assert.equal(await page.evaluate(async () => (await browser.storage.local.get('credEnc')).credEnc), undefined);
  page.assertNoErrors();
  await page.close();
});

test('save dialog: a picked quick choice is sent with the save', async () => {
  const creds = await encryptedCredentials({ nextcloudUrl: 'https://cloud.example.com', username: 'u', appPassword: 'p', backendKind: 'nextcloud' });
  const page = await openPage('save-dialog.html', 'de', { ...creds, _merlinPendingSave_abc: { url: 'https://example.org/a', tabId: 1, windowId: 9 } });
  await page.route('https://cloud.example.com/**', r => r.fulfill({
    json: r.request().url().endsWith('/api/reminders') ? { reminders: [] } : r.request().url().endsWith('/api/settings') ? {} : [],
  }));
  await page.goto(fileUrl('save-dialog.html') + '?id=abc');
  await page.waitForSelector('.reminder-chip[data-key="off"][aria-checked="true"]');
  await page.click('.reminder-chip[data-key="tomorrow"]');
  await page.evaluate(() => { window.close = () => {}; });
  await page.click('#saveBtn');
  const sent = await page.evaluate(() => window.__sent);
  assert.ok(sent.at(-1).remindAt > Date.now());
  page.assertNoErrors();
});

test('reminder window: shows the article and sends the chosen action', async () => {
  const page = await openPage('reminder.html', 'de', {
    _merlinReminders: { 2: { articleId: 2, title: 'Fällig jetzt', remindAt: 100 } },
    _merlinRemindersNotified: { 2: 100 },
  });
  await page.goto(fileUrl('reminder.html') + '?id=2&at=100');
  await page.waitForFunction(() => document.getElementById('title').textContent === 'Fällig jetzt');
  assert.equal(await page.textContent('#openBtn'), de('reminders_open'));
  await page.evaluate(() => { window.close = () => {}; });
  await page.click('#dismissBtn');
  assert.deepEqual(await page.evaluate(() => window.__sent.at(-1)),
    { type: 'merlin:reminderAction', action: 'dismiss', articleId: 2, remindAt: 100 });
  page.assertNoErrors();
  await page.close();
});
