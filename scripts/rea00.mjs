// Run with Node 22.18+ on the affected machine. Never print provider content.
const key = process.env.NVIDIA_API_KEY;
const endpoint = 'https://integrate.api.nvidia.com/v1/chat/completions';
const model = 'nvidia/nemotron-3.5-bolt-e4b';

function classify(body) {
  const rules = [
    [/max_tokens|max_completion_tokens|context length/i, 'TOKEN_LIMIT'],
    [/unsupported model|model.*(unknown|not found|unavailable|invalid)/i, 'MODEL'],
    [/streaming|stream\b/i, 'STREAM'],
    [/quota|credit|billing/i, 'QUOTA'],
    [/credential|api.key|authoriz|bearer/i, 'AUTH'],
    [/messages|chat template/i, 'MESSAGES'],
    [/validation|invalid parameter/i, 'PARAMETER']
  ];
  return rules.find(([pattern]) => pattern.test(body))?.[1] ?? 'UNKNOWN';
}

async function probe(stream, capped = false) {
  const signal = AbortSignal.timeout(60000);
  const started = Date.now();
  const result = { mode: stream ? 'SSE' : 'JSON', capped, status: null };
  try {
    const response = await fetch(endpoint, {
      method: 'POST', signal, redirect: 'error',
      headers: {
        Authorization: 'Bearer ' + key,
        Accept: stream ? 'text/event-stream' : 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model, messages: [{ role: 'user', content: 'Bonjour' }], stream,
        ...(capped ? { max_tokens: 256 } : {})
      })
    });
    result.status = response.status;
    const body = await response.text();
    if (!response.ok) {
      result.issue = classify(body.slice(0, 8192));
    } else if (stream) {
      const data = body.split(/\r?\n/).filter(line => line.startsWith('data:'))
        .map(line => line.slice(5).trim()).filter(Boolean);
      result.complete = data.at(-1) === '[DONE]';
      result.text = data.filter(item => item !== '[DONE]').some(item =>
        Boolean(JSON.parse(item).choices?.[0]?.delta?.content?.trim()));
    } else {
      const choice = JSON.parse(body).choices?.[0];
      result.text = Boolean(choice?.message?.content?.trim());
      result.complete = choice?.finish_reason === 'stop';
    }
  } catch {
    result.issue = signal.aborted ? 'TIMEOUT' : result.status ? 'BODY_OR_FORMAT' : 'NETWORK';
  }
  result.ms = Date.now() - started;
  console.log(JSON.stringify(result));
  return result;
}

console.log('REA-00', process.version, process.platform, model);
if (!key || !key.trim() || key.trim() !== key || /[\r\n]/.test(key)) {
  console.log(key ? 'NVIDIA_API_KEY_INVALID_FORMAT' : 'NVIDIA_API_KEY_MISSING');
  process.exitCode = 2;
} else {
  const results = [await probe(false)];
  const canContinue = r => [200, 400].includes(r.status) &&
    !['AUTH', 'QUOTA', 'TIMEOUT'].includes(r.issue);
  if (canContinue(results[0])) results.push(await probe(true));
  if (results.length === 2 && results.every(r => canContinue(r) && r.status === 400)) {
    results.push(await probe(false, true));
  }
  if (!results.every(r => r.text && r.complete && !r.issue)) process.exitCode = 1;
}
