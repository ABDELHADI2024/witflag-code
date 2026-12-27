import { test } from 'node:test';
import assert from 'node:assert/strict';
import { githubSummarizeCommitChecks } from '../src/github.mjs';

test('GitHub check summary succeeds only when every check has an accepted conclusion', () => {
  assert.deepEqual(githubSummarizeCommitChecks([
    { name: 'build', status: 'completed', conclusion: 'success' },
    { name: 'docs', status: 'completed', conclusion: 'neutral' },
    { name: 'optional', status: 'completed', conclusion: 'skipped' },
  ]), {
    state: 'success', total: 3, pending: 0, successful: 3, failed: 0, failures: [],
  });
});

test('GitHub check summary remains pending while any check is queued or running', () => {
  assert.deepEqual(githubSummarizeCommitChecks([
    { name: 'linux', status: 'completed', conclusion: 'success' },
    { name: 'windows', status: 'in_progress', conclusion: null },
    { name: 'browser', status: 'queued', conclusion: null },
  ]), {
    state: 'pending', total: 3, pending: 2, successful: 1, failed: 0, failures: [],
  });
});

test('GitHub check summary fails closed for unsuccessful or unknown conclusions', () => {
  assert.deepEqual(githubSummarizeCommitChecks([
    { name: 'linux', status: 'completed', conclusion: 'success' },
    { name: 'security', status: 'completed', conclusion: 'action_required' },
    { name: 'unknown', status: 'completed', conclusion: null },
  ]), {
    state: 'failure', total: 3, pending: 0, successful: 1, failed: 2,
    failures: [
      { name: 'security', conclusion: 'action_required' },
      { name: 'unknown', conclusion: 'missing' },
    ],
  });
});

test('GitHub check summary never treats an empty result as success', () => {
  assert.deepEqual(githubSummarizeCommitChecks([]), {
    state: 'unknown', total: 0, pending: 0, successful: 0, failed: 0, failures: [],
  });
});

test('GitHub check summary rejects malformed input', () => {
  for (const value of [null, {}, [{ name: '', status: 'completed', conclusion: 'success' }], [{ name: 'x', status: 'waiting', conclusion: null }]]) {
    assert.throws(() => githubSummarizeCommitChecks(value), /Invalid GitHub checks/);
  }
});
test('GitHub check summary does not let a premature success conclusion override a running status', () => {
  assert.deepEqual(githubSummarizeCommitChecks([
    { name: 'build', status: 'in_progress', conclusion: 'success' },
    { name: 'build', status: 'completed', conclusion: 'success' },
  ]), {
    state: 'pending', total: 2, pending: 1, successful: 1, failed: 0, failures: [],
  });
});
