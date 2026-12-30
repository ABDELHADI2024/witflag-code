import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm, access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {openSessions} from '../src/sessions.mjs';

test('session write fails closed after busy_timeout and preserves the committed revision', {skip: process.platform === 'win32' ? 'Session database remains fail-closed until native NTFS ACL validation is implemented' : false}, async () => {
  const root = await mkdtemp(join(tmpdir(), 'wit-session-busy-timeout-'));
  const path = join(root, 'sessions.db');
  const ready = join(root, 'lock-ready');
  let store;
  let child;
  try {
    store = openSessions(path, root);
    const session = store.bind('busy-timeout', 'openai', 'model');
    session.load();
    const committed = [
      {role: 'user', content: 'committed request'},
      {role: 'assistant', content: 'committed response'}
    ];
    session.save(committed, {revision: 'committed'});

    const source = `
      import {DatabaseSync} from 'node:sqlite';
      import {writeFile} from 'node:fs/promises';
      const [path, ready] = process.argv.slice(1);
      const db = new DatabaseSync(path);
      db.exec('PRAGMA busy_timeout=10000; BEGIN IMMEDIATE');
      await writeFile(ready, 'locked');
      setTimeout(() => {
        try { db.exec('COMMIT'); db.close(); }
        catch (error) { console.error(error.message); process.exitCode = 1; }
      }, 6200);
    `;
    child = spawn(process.execPath, ['--input-type=module', '-e', source, path, ready], {stdio: ['ignore', 'ignore', 'pipe']});
    let stderr = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => { stderr += chunk; });

    const deadline = Date.now() + 10000;
    let lockReady = false;
    while (Date.now() < deadline) {
      try { await access(ready); lockReady = true; break; }
      catch {
        if (child.exitCode !== null || child.signalCode !== null) {
          throw Error('Lock holder exited before acquiring lock: ' + stderr);
        }
        await delay(10);
      }
    }
    assert.equal(lockReady, true, 'lock holder must signal readiness');

    const started = Date.now();
    assert.throws(
      () => session.save(
        [{role: 'user', content: 'uncommitted request'}, {role: 'assistant', content: 'must not persist'}],
        {revision: 'uncommitted'}
      ),
      /database is locked|SQLITE_BUSY/i
    );
    const elapsed = Date.now() - started;
    assert.ok(elapsed >= 4500, 'writer should wait close to the configured busy_timeout');
    assert.ok(elapsed < 6000, 'writer should fail before the lock holder releases');

    const exit = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { child.kill(); reject(Error('Lock holder process timed out')); }, 10000);
      child.once('error', error => { clearTimeout(timer); reject(error); });
      child.once('exit', (code, signal) => { clearTimeout(timer); resolve({code, signal}); });
    });
    assert.equal(exit.code, 0, stderr);
    // The failed write must not advance the in-memory optimistic revision.
    assert.deepEqual(session.load(), committed);
    assert.deepEqual(session.meta, {revision: 'committed'});
    const retry = [
      {role: 'user', content: 'retry request'},
      {role: 'assistant', content: 'retry committed'}
    ];
    session.save(retry, {revision: 'retry-after-busy'});
    assert.deepEqual(session.load(), retry);
    assert.deepEqual(session.meta, {revision: 'retry-after-busy'});
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) child.kill();
    store?.close();
    await rm(root, {recursive: true, force: true});
  }
});
