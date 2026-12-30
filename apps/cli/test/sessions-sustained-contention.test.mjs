import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm, access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {openSessions} from '../src/sessions.mjs';

test('session writer survives sustained cross-process SQLite contention without losing the latest revision', {skip: process.platform === 'win32' ? 'Session database remains fail-closed until native NTFS ACL validation is implemented' : false}, async () => {
  const root = await mkdtemp(join(tmpdir(), 'wit-session-sustained-'));
  const path = join(root, 'sessions.db');
  const ready = join(root, 'lock-ready');
  let store;
  let child;
  try {
    store = openSessions(path, root);
    const session = store.bind('sustained', 'openai', 'model');
    session.load();
    session.save([{ role: 'user', content: 'baseline request' }, { role: 'assistant', content: 'baseline response' }], { revision: 'baseline' });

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
      }, 2200);
    `;
    child = spawn(process.execPath, ['--input-type=module', '-e', source, path, ready], {stdio:['ignore','ignore','pipe']});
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
    session.save([{ role: 'user', content: 'latest' }, { role: 'assistant', content: 'committed' }], { revision: 1 });
    const elapsed = Date.now() - started;
    assert.ok(elapsed >= 1500, 'writer should wait through sustained lock contention');
    assert.ok(elapsed < 5000, 'writer should finish before busy_timeout expires');

    const exit = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { child.kill(); reject(Error('Lock holder process timed out')); }, 10000);
      child.once('error', error => { clearTimeout(timer); reject(error); });
      child.once('exit', (code, signal) => { clearTimeout(timer); resolve({code, signal}); });
    });
    assert.equal(exit.code, 0, stderr);
    assert.deepEqual(session.load(), [{role:'user',content:'latest'},{role:'assistant',content:'committed'}]);
    assert.deepEqual(session.meta, {revision:1});
  } finally {
    if (child && child.exitCode === null) child.kill();
    store?.close();
    await rm(root, {recursive:true, force:true});
  }
});
