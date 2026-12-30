import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,access,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {openSessions} from '../src/sessions.mjs';

test('session writer waits for a short SQLite BEGIN IMMEDIATE lock and commits within busy_timeout', {skip: process.platform === 'win32' ? 'Session database remains fail-closed until native NTFS ACL validation is implemented' : false}, async () => {
  const root = await mkdtemp(join(tmpdir(), 'wit-session-contention-'));
  const path = join(root, 'sessions.db');
  const ready = join(root, 'lock-ready');
  let store;
  let child;
  try {
    store = openSessions(path, root);
    const session = store.bind('contended', 'openai', 'model');
    session.load();
    session.save([{ role: 'user', content: 'before' }, { role: 'assistant', content: 'saved' }], { revision: 'before' });

    const source = `
      import { DatabaseSync } from 'node:sqlite';
      import { writeFile } from 'node:fs/promises';
      const [path, ready] = process.argv.slice(1);
      const db = new DatabaseSync(path);
      db.exec('PRAGMA busy_timeout=5000; BEGIN IMMEDIATE');
      await writeFile(ready, 'locked');
      setTimeout(() => {
        try { db.exec('COMMIT'); db.close(); }
        catch (error) { console.error(error.message); process.exitCode = 1; }
      }, 350);
    `;
    child = spawn(process.execPath, ['--input-type=module', '-e', source, path, ready], { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => { stderr += chunk; });

    const deadline = Date.now() + 10000;
    while (Date.now() < deadline) {
      try { await access(ready); break; }
      catch {
        if (child.exitCode !== null) throw Error('Lock holder exited before acquiring lock: ' + stderr);
        await delay(10);
      }
    }
    await access(ready);

    const started = Date.now();
    session.save([{ role: 'user', content: 'after' }, { role: 'assistant', content: 'committed after lock' }], { revision: 'after' });
    const elapsed = Date.now() - started;
    assert.ok(elapsed >= 150, 'writer should have waited for the held SQLite lock');
    assert.ok(elapsed < 5000, 'writer should complete within the configured busy_timeout');

    const exit = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { child.kill(); reject(Error('Lock holder process timed out')); }, 10000);
      child.once('error', error => { clearTimeout(timer); reject(error); });
      child.once('exit', (code, signal) => { clearTimeout(timer); resolve({ code, signal }); });
    });
    assert.equal(exit.code, 0, stderr);
    assert.deepEqual(session.load(), [{ role: 'user', content: 'after' }, { role: 'assistant', content: 'committed after lock' }]);
    assert.deepEqual(session.meta, { revision: 'after' });
  } finally {
    if (child && child.exitCode === null) child.kill();
    store?.close();
    await rm(root, { recursive: true, force: true });
  }
});
