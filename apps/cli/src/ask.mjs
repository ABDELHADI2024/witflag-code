import { lazyVault } from './vault.mjs';
import { resolveCredential } from './credentials.mjs';
import { Registry } from '../../../packages/providers/src/index.ts';
import { createCompatibleProvider } from '../../../packages/providers/src/compatible.ts';
import { createAnthropicProvider } from '../../../packages/providers/src/anthropic.ts';
import { createGeminiProvider } from '../../../packages/providers/src/gemini.ts';

import {providerCatalog} from './provider-catalog.mjs';
const factories={compatible:createCompatibleProvider,anthropic:createAnthropicProvider,gemini:createGeminiProvider};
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
  let done = false, usage, outputBytes=0;
  for await (const event of registry.resolve(provider, model, capabilities).stream({modelId: model, messages: [...history, {role: 'user', content: prompt,...(images?.length?{images}:{})}], signal, tools})) {
    if (event.type === 'text') {outputBytes+=Buffer.byteLength(event.text);if(outputBytes>1048576)throw Error('Response limit exceeded');onText(event.text);}
    if (event.type === 'usage') {if(![event.inputTokens,event.outputTokens].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000000))throw Error('Invalid provider usage');usage = {inputTokens: event.inputTokens, outputTokens: event.outputTokens};}
    if (event.type === 'done') done = true;
    if (event.type === 'tool_call') { if (!onToolCall) throw Error('Unexpected tool call'); onToolCall(event.call); }
  }
  if (!done) throw Error('Incomplete provider response');
  return usage;
}
