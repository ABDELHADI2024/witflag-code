import { lazyVault } from './vault.mjs';
import { resolveCredential } from './credentials.mjs';
import { Registry } from '../../../packages/providers/src/index.ts';
import { createCompatibleProvider } from '../../../packages/providers/src/compatible.ts';
import { createAnthropicProvider } from '../../../packages/providers/src/anthropic.ts';
import { createGeminiProvider } from '../../../packages/providers/src/gemini.ts';
import { createNvidiaProvider, candidateModels } from '../../../packages/nvidia/src/index.ts';
import { ProviderFailure } from '../../../packages/providers/src/availability.ts';

import {providerCatalog} from './provider-catalog.mjs';
// The NVIDIA adapter (packages/nvidia) takes a verified-model allow-list
// instead of an endpoint/model registry; a model explicitly selected on
// the CLI is treated as user-verified, candidate models are pre-verified.
const nvidiaFactory=o=>createNvidiaProvider({policy:o.policy,getKey:o.getKey,authorize:o.authorize,verifiedModelIds:new Set([o.modelIds[0],...candidateModels]),transport:o.transport});
const factories={compatible:createCompatibleProvider,anthropic:createAnthropicProvider,gemini:createGeminiProvider,nvidia:nvidiaFactory};
const configs=Object.fromEntries(Object.entries(providerCatalog).map(([id,p])=>[id,[p.endpoint,p.credential,factories[p.adapter]]]));
export async function ask({provider, model, prompt, history = [], images, tools, onToolCall, signal, env = process.env, vault = lazyVault, transport, onText = () => {}}) {
  if (!Object.hasOwn(configs, provider)) throw Error('Unsupported provider');
  if (!/^[A-Za-z0-9._:/-]{1,256}$/.test(model ?? '')) throw Error('A valid --model is required');
  if (typeof prompt !== 'string' || !prompt.trim() || Buffer.byteLength(prompt)>262144) throw Error('Prompt is required');
  if (!Array.isArray(history) || history.length > 126 || history.some(m => !['user','assistant','tool'].includes(m.role) || typeof m.content !== 'string') || Buffer.byteLength(JSON.stringify(history))>4000000) throw Error('Invalid history');
  const [endpoint, , factory] = configs[provider];
  const local=providerCatalog[provider].credential===null;
  const key = local?undefined:await resolveCredential(provider,{env,vault});
  const adapter = factory({id: provider, endpoint, modelIds: [model], policy: {capabilities: ['network.request'], allowedOrigins: [new URL(endpoint).origin]}, allowAnonymous:local, getKey: async () => key, authorize: async () => true, transport});
  const registry = new Registry();
  const capabilities=['text','stream',...(tools?.length?['tools']:[]),...(images?.length?['vision']:[])];
  registry.register(adapter, [{providerId: provider, modelId: model, capabilities}]);
  // Retry only transient upstream failures (503/429 before anything was
  // emitted). Once text or a tool call has been produced, re-running the
  // request would duplicate output or side effects, so surface the error.
  const retryableKinds = new Set(['unavailable', 'rate_limited']);
  const sleep = (ms) => new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason ?? Error('Aborted'));
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason ?? Error('Aborted')); }, { once: true });
  });
  for (let attempt = 0; ; attempt++) {
    let done = false, usage, outputBytes = 0, emitted = false;
    try {
      for await (const event of registry.resolve(provider, model, capabilities).stream({modelId: model, messages: [...history, {role: 'user', content: prompt,...(images?.length?{images}:{})}], signal, tools})) {
        if (event.type === 'text') {emitted = true; outputBytes+=Buffer.byteLength(event.text);if(outputBytes>1048576)throw Error('Response limit exceeded');onText(event.text);}
        if (event.type === 'usage') {if(![event.inputTokens,event.outputTokens].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000000))throw Error('Invalid provider usage');usage = {inputTokens: event.inputTokens, outputTokens: event.outputTokens};}
        if (event.type === 'done') done = true;
        if (event.type === 'tool_call') { if (!onToolCall) throw Error('Unexpected tool call'); emitted = true; onToolCall(event.call); }
      }
      if (!done) throw Error('Incomplete provider response');
      return usage;
    } catch (error) {
      const retryable = error instanceof ProviderFailure && retryableKinds.has(error.kind) && !emitted && attempt < 2 && !signal?.aborted;
      if (!retryable) throw error;
      const hinted = error.retryAt ? error.retryAt - Date.now() : 0;
      await sleep(Math.min(15000, Math.max(1000 * 2 ** attempt, hinted)));
    }
  }
}
