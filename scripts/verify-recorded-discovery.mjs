import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { createBrowserQaServer } from '../src/app.mjs';
import { modelChooser } from '../src/qa.mjs';

const archive = new URL('../docs/results/2026/11-18/browser-qa-live.json', import.meta.url);
const bytes = await readFile(archive);
const { live } = JSON.parse(bytes);
const sha256 = value => createHash('sha256').update(value).digest('hex');
const key = ({ goal, path, history }) => JSON.stringify([goal, path, history]);
const records = new Map(live.receipts.map(receipt => [key(receipt), receipt]));
assert.equal(records.size, live.receipts.length);

const scratch = await mkdtemp(join(tmpdir(), 'browser-qa-recorded-discovery-'));
const nativeFetch = globalThis.fetch;
const counts = { recordedRepliesUsed: 0, matchingSnapshotHashes: 0, matchingRequestBodyHashes: 0,
  openedContexts: 0, closedContexts: 0, peakContexts: 0 };
const servers = new Set();
let showExactSearch = true;

async function listen(server, port = 0) {
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  servers.add(server);
  return server.address().port;
}

async function close(server) {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  servers.delete(server);
}

const site = createServer((request, response) => {
  const home = `<h1>Cedar Atlas</h1>
    <a href="/collections">Browse collections</a>
    <form id="search"><label>Collection query <input required type="search"></label>
      <button type="submit">Find collection</button></form>
    <p id="result" role="status"></p>
    <script>document.querySelector('#search').onsubmit = event => {
      event.preventDefault();
      const query = event.currentTarget.querySelector('input').value;
      document.querySelector('#result').textContent = 'Search matches for ' + query +
        ${JSON.stringify(showExactSearch ? '' : ' are unavailable')};
    };</script>`;
  const pages = new Map([
    ['/', home],
    ['/collections', '<h1>Cedar Atlas collections</h1><a href="/visit">Plan a fictional visit</a>'],
    ['/visit', '<h1>Visit the Cedar Atlas</h1>'],
  ]);
  const content = pages.get(request.url);
  response.writeHead(content ? 200 : 404, { 'content-type': 'text/html; charset=utf-8',
    'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; form-action 'self'" });
  response.end(`<!doctype html><html lang="en"><title>Cedar Atlas</title>${content ?? 'Not found'}</html>`);
});

let verification;
try {
  const target = `http://127.0.0.1:${await listen(site)}/`;
  const portProbe = createServer();
  const port = await listen(portProbe);
  await close(portProbe);
  const origin = `http://127.0.0.1:${port}`;
  const qa = await createBrowserQaServer({ port, allowedOrigins: new Set([new URL(target).origin]),
    dataDirectory: pathToFileURL(join(scratch, 'suite') + '/'), choose: () => modelChooser('recorded-fixture-key', live.model),
    async launch() {
      const browser = await chromium.launch({ headless: true, chromiumSandbox: true, timeout: 10_000,
        ...(process.env.QA_CHROME_PATH ? { executablePath: process.env.QA_CHROME_PATH } : {}) });
      const openContext = browser.newContext.bind(browser);
      browser.newContext = async options => {
        const context = await openContext(options);
        counts.openedContexts++;
        counts.peakContexts = Math.max(counts.peakContexts, counts.openedContexts - counts.closedContexts);
        context.once('close', () => { counts.closedContexts++; });
        return context;
      };
      return browser;
    },
  });
  await listen(qa, port);
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses', 'Only archived discovery replies are available');
    assert.equal(options.headers.authorization, 'Bearer recorded-fixture-key');
    const body = JSON.parse(options.body);
    assert.equal(body.model, live.model);
    assert.equal(body.store, false);
    const context = JSON.parse(body.input.slice(body.input.indexOf('\n') + 1));
    const receipt = records.get(key(context));
    assert.ok(receipt, `No archived reply for ${context.goal} at ${context.path}, step ${context.history.length + 1}`);
    assert.deepEqual(context.coverage, receipt.coverage);
    assert.equal(context.feedback, undefined);
    assert.equal(receipt.replay.id, receipt.responseId);
    assert.equal(receipt.replay.model, live.model);
    assert.ok(context.snapshot.trim(), 'The native page supplies an accessibility snapshot');
    counts.matchingSnapshotHashes += Number(sha256(context.snapshot) === receipt.snapshotSha256);
    counts.matchingRequestBodyHashes += Number(sha256(options.body) === receipt.requestSha256);
    counts.recordedRepliesUsed++;
    records.delete(key(context));
    return Response.json(receipt.replay);
  };

  async function request(path, payload) {
    const result = await nativeFetch(origin + path, payload ? { method: 'POST', redirect: 'error',
      headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ url: target, ...payload }) } : undefined);
    return { status: result.status, body: await result.json() };
  }

  const found = await request('/api/run', { discover: 3 });
  assert.equal(found.status, 200);
  assert.deepEqual(found.body.incompleteDiscoveries, []);
  assert.equal(found.body.duplicateDiscoveries, 0);
  const drafts = found.body.drafts;
  const content = items => items.map(({ title, steps }) => ({ title, steps }));
  assert.deepEqual(content(drafts), content(live.discover.drafts));
  assert.equal(records.size, 0);
  assert.equal(counts.recordedRepliesUsed, live.receipts.length);
  assert.ok(counts.peakContexts >= 2);

  const search = drafts.find(draft => draft.steps.some(step => step.action === 'fill'));
  const revised = live.searchLifecycle.refinedSteps;
  const invalid = [...revised.slice(0, -1), { action: 'assert-text', text: 'Unexpected search results' }];
  const failedEdit = await request('/api/trajectory', { action: 'refine', id: search.id, steps: invalid });
  assert.deepEqual(failedEdit, { status: 400, body: { error: 'Trajectory failed verification at step 3' } });
  const read = await request(`/api/suite?url=${encodeURIComponent(target)}`);
  assert.deepEqual(read.body.find(item => item.id === search.id), search);
  const refined = await request('/api/trajectory', { action: 'refine', id: search.id, steps: revised });
  assert.equal(refined.status, 200);
  assert.deepEqual(refined.body.steps, revised);
  for (const draft of drafts) {
    const stored = await request('/api/trajectory', { action: 'store', id: draft.id });
    assert.equal(stored.status, 200);
    assert.equal(stored.body.state, 'stored');
  }

  const positive = await request('/api/run', { discover: 0 });
  assert.equal(positive.status, 200);
  assert.deepEqual(positive.body.replayed.map(result => [result.id, result.passed]), drafts.map(draft => [draft.id, true]));
  showExactSearch = false;
  const negative = await request('/api/run', { discover: 0 });
  assert.equal(negative.status, 200);
  assert.deepEqual(negative.body.replayed.filter(result => !result.passed).map(({ id, failedStep, action }) =>
    [id, failedStep, action]), [[search.id, 3, 'assert-text']]);
  const discarded = await request('/api/trajectory', { action: 'discard', id: search.id });
  assert.equal(discarded.body.state, 'discarded');
  const remaining = await request('/api/run', { discover: 0 });
  assert.equal(remaining.status, 200);
  assert.deepEqual(remaining.body.replayed.map(({ id, passed }) => [id, passed]),
    drafts.filter(draft => draft.id !== search.id).map(draft => [draft.id, true]));
  assert.equal(counts.recordedRepliesUsed, live.receipts.length);
  assert.equal(counts.openedContexts, counts.closedContexts);
  verification = { archive: 'docs/results/2026/11-18/browser-qa-live.json', archiveSha256: sha256(bytes), model: live.model,
    matchedByGoalPathHistory: counts.recordedRepliesUsed, reproducedDrafts: drafts.length, storedReplaysPassed: positive.body.replayed.length,
    negativeSearchFailedAt: 3, remainingAfterDiscard: remaining.body.replayed.length, providerNetworkRequests: 0, ...counts };
} finally {
  globalThis.fetch = nativeFetch;
  try { await Promise.all([...servers].map(close)); }
  finally {
    await rm(scratch, { recursive: true, force: true });
    await assert.rejects(access(scratch), { code: 'ENOENT' });
  }
}
console.log(JSON.stringify({ ...verification, scratchRemoved: true }, null, 2));
