// Minimal GitHub REST client for the `github` CLI commands.
// Conventions mirror models.mjs (injectable transport, bounded reads,
// generic errors with no response-body echo) and credentials.mjs
// (environment-first secret resolution). The token is never logged,
// returned, or included in error messages.
const API_BASE = 'https://api.github.com';

export function parseRepo(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value)) throw Error('Invalid repository; expected OWNER/NAME');
  const [owner, repo] = value.split('/');
  if (owner === '.' || owner === '..' || repo === '.' || repo === '..') throw Error('Invalid repository; expected OWNER/NAME');
  return { owner, repo };
}

function validPullNumber(value) {
  return Number.isSafeInteger(value) && value > 0 && value <= 2147483647;
}

export function resolveGitHubToken(env = process.env) {
  for (const name of ['GITHUB_TOKEN', 'GH_TOKEN']) {
    const value = env[name];
    if (value === undefined || value === '') continue;
    if (typeof value !== 'string' || value.length > 8192 || value.trim() !== value || /[\x00-\x20\x7f]/.test(value)) throw Error('Invalid credential in ' + name);
    return value;
  }
  return undefined;
}

async function readBoundedJson(response) {
  if (!response.body) throw Error('Missing GitHub response');
  const reader = response.body.getReader();
  const chunks = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 1048576) throw Error('GitHub response too large');
      chunks.push(Buffer.from(value));
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    throw Error('Invalid GitHub response');
  }
}

async function githubRequest(path, { method = 'GET', body, token, transport = fetch, signal } = {}) {
  const timeout = AbortSignal.timeout(15000);
  let response;
  try {
    response = await transport(API_BASE + path, {
      method,
      redirect: 'error',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    if (error?.name === 'AbortError' || error?.name === 'TimeoutError') throw error;
    throw Error('GitHub request unavailable');
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw Error('GitHub request failed (HTTP ' + response.status + ')');
  }
  return readBoundedJson(response);
}

const repoPath = repo => '/repos/' + encodeURIComponent(repo.owner) + '/' + encodeURIComponent(repo.repo);

export async function githubStatus(repoValue, { env = process.env, transport, signal } = {}) {
  const repo = parseRepo(repoValue);
  const data = await githubRequest(repoPath(repo), { token: resolveGitHubToken(env), transport, signal });
  if (!data || typeof data !== 'object') throw Error('Invalid GitHub response');
  return {
    full_name: data.full_name ?? null,
    default_branch: data.default_branch ?? null,
    open_issues_count: Number.isSafeInteger(data.open_issues_count) ? data.open_issues_count : null,
    pushed_at: data.pushed_at ?? null,
    html_url: data.html_url ?? null,
  };
}

export async function githubListPullRequests(repoValue, { env = process.env, transport, signal } = {}) {
  const repo = parseRepo(repoValue);
  const token = resolveGitHubToken(env);
  const all = [];
  // GitHub caps a page at 100. Bound traversal to 10 pages (1000 PRs).
  for (let page = 1; page <= 10; page++) {
    const data = await githubRequest(repoPath(repo) + '/pulls?state=open&per_page=100&page=' + page, { token, transport, signal });
    if (!Array.isArray(data) || data.length > 100 || data.some(pr =>
      !pr || typeof pr !== 'object' || Array.isArray(pr) ||
      !Number.isSafeInteger(pr.number) || pr.number <= 0 ||
      typeof pr.title !== 'string' || typeof pr.state !== 'string' ||
      typeof pr.head?.ref !== 'string' || typeof pr.html_url !== 'string'
    )) throw Error('Invalid GitHub response');
    all.push(...data);
    if (data.length < 100) break;
    if (page === 10) throw Error('Too many GitHub pull requests');
  }
  return all.map(pr => ({
    number: pr?.number ?? null,
    title: pr?.title ?? null,
    state: pr?.state ?? null,
    head_ref: pr?.head?.ref ?? null,
    html_url: pr?.html_url ?? null,
  }));
}

export async function githubViewPullRequest(repoValue, number, { env = process.env, transport, signal } = {}) {
  const repo = parseRepo(repoValue);
  if (!validPullNumber(number)) throw Error('Invalid pull request number');
  const data = await githubRequest(repoPath(repo) + '/pulls/' + number, { token: resolveGitHubToken(env), transport, signal });
  if (!data || typeof data !== 'object') throw Error('Invalid GitHub response');
  return {
    number: data.number ?? null,
    title: data.title ?? null,
    state: data.state ?? null,
    head_ref: data.head?.ref ?? null,
    base_ref: data.base?.ref ?? null,
    additions: Number.isSafeInteger(data.additions) ? data.additions : null,
    deletions: Number.isSafeInteger(data.deletions) ? data.deletions : null,
    html_url: data.html_url ?? null,
  };
}

// Write operation. The token check happens before any transport call:
// a missing/invalid token refuses the action without touching the network.
export async function githubCommentPullRequest(repoValue, number, commentBody, { env = process.env, transport, signal } = {}) {
  const repo = parseRepo(repoValue);
  if (!validPullNumber(number)) throw Error('Invalid pull request number');
  if (typeof commentBody !== 'string' || !commentBody.trim() || Buffer.byteLength(commentBody) > 65536) throw Error('Invalid comment');
  const token = resolveGitHubToken(env);
  if (!token) throw Error('GitHub token required for write operations; set GITHUB_TOKEN or GH_TOKEN');
  const data = await githubRequest(repoPath(repo) + '/issues/' + number + '/comments', {
    method: 'POST',
    body: { body: commentBody },
    token,
    transport,
    signal,
  });
  if (!data || typeof data !== 'object') throw Error('Invalid GitHub response');
  return { id: data.id ?? null, html_url: data.html_url ?? null };
}


function validGitHubRef(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 255 &&
    /^[A-Za-z0-9._/-]+$/.test(value) && !value.includes('..') &&
    !value.startsWith('/') && !value.endsWith('/') && !value.endsWith('.lock');
}

export async function githubListPullRequestReviews(repoValue, number, { env = process.env, transport, signal } = {}) {
  const repo = parseRepo(repoValue);
  if (!validPullNumber(number)) throw Error('Invalid pull request number');
  const token = resolveGitHubToken(env);
  const all = [];
  for (let page = 1; page <= 10; page++) {
    const data = await githubRequest(repoPath(repo) + '/pulls/' + number + '/reviews?per_page=100&page=' + page, { token, transport, signal });
    if (!Array.isArray(data) || data.length > 100 || data.some(review =>
      !review || typeof review !== 'object' || Array.isArray(review) ||
      !Number.isSafeInteger(review.id) || review.id <= 0 ||
      typeof review.state !== 'string' || typeof review.user?.login !== 'string'
    )) throw Error('Invalid GitHub response');
    all.push(...data);
    if (data.length < 100) break;
    if (page === 10) throw Error('Too many GitHub pull request reviews');
  }
  return all.map(review => ({
    id: review.id,
    user: review.user.login,
    state: review.state,
    submitted_at: typeof review.submitted_at === 'string' ? review.submitted_at : null,
    commit_id: typeof review.commit_id === 'string' ? review.commit_id : null,
    html_url: typeof review.html_url === 'string' ? review.html_url : null,
  }));
}

export async function githubListCommitChecks(repoValue, ref, { env = process.env, transport, signal } = {}) {
  const repo = parseRepo(repoValue);
  if (!validGitHubRef(ref)) throw Error('Invalid GitHub ref');
  const token = resolveGitHubToken(env);
  const all = [];
  for (let page = 1; page <= 10; page++) {
    const data = await githubRequest(repoPath(repo) + '/commits/' + encodeURIComponent(ref) + '/check-runs?per_page=100&page=' + page, { token, transport, signal });
    if (!data || typeof data !== 'object' || Array.isArray(data) ||
        !Number.isSafeInteger(data.total_count) || !Array.isArray(data.check_runs) ||
        data.check_runs.length > 100 || data.check_runs.some(check =>
          !check || typeof check !== 'object' || Array.isArray(check) ||
          typeof check.name !== 'string' || !['queued','in_progress','completed'].includes(check.status) ||
          (check.conclusion !== null && check.conclusion !== undefined && typeof check.conclusion !== 'string')
        )) throw Error('Invalid GitHub response');
    all.push(...data.check_runs);
    if (all.length >= data.total_count || data.check_runs.length < 100) break;
    if (page === 10) throw Error('Too many GitHub check runs');
  }
  return all.map(check => ({
    name: check.name,
    status: check.status,
    conclusion: typeof check.conclusion === 'string' ? check.conclusion : null,
    started_at: typeof check.started_at === 'string' ? check.started_at : null,
    completed_at: typeof check.completed_at === 'string' ? check.completed_at : null,
    html_url: typeof check.html_url === 'string' ? check.html_url : null,
  }));
}

 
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
    if (check.status !== 'completed') { pending++; continue; }
    if (['success', 'neutral', 'skipped'].includes(check.conclusion)) { successful++; continue; }
    failures.push({ name: check.name, conclusion: check.conclusion ?? 'missing' });
  }
  const failed = failures.length;
  return { state: failed > 0 ? 'failure' : pending > 0 ? 'pending' : 'success', total: checks.length, pending, successful, failed, failures };
}
