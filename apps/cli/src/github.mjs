// Fail-closed aggregation for callers that need a single required-check decision.
// Empty or unknown results never count as success.
export function githubSummarizeCommitChecks(checks) {
  if (!Array.isArray(checks) || checks.some(check =>
    !check || typeof check !== 'object' || Array.isArray(check) ||
    typeof check.name !== 'string' || !check.name ||
    !['queued', 'in_progress', 'completed'].includes(check.status) ||
    (check.conclusion !== null && check.conclusion !== undefined && typeof check.conclusion !== 'string')
  )) throw Error('Invalid GitHub checks');
  if (checks.length === 0) return { state: 'unknown', total: 0, pending: 0, successful: 0, failed: 0, failures: [] };

  let pending = 0;
  let successful = 0;
  const failures = [];
  for (const check of checks) {
    if (check.status !== 'completed') {
      pending++;
      continue;
    }
    if (['success', 'neutral', 'skipped'].includes(check.conclusion)) {
      successful++;
      continue;
    }
    failures.push({
      name: check.name,
      conclusion: check.conclusion ?? 'missing',
    });
  }
  const failed = failures.length;
  return {
    state: failed > 0 ? 'failure' : pending > 0 ? 'pending' : 'success',
    total: checks.length,
    pending,
    successful,
    failed,
    failures,
  };
}
