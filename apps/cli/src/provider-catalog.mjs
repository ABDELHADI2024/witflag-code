export const providerCatalog=Object.freeze(Object.fromEntries(Object.entries({
 openai:['https://api.openai.com/v1/chat/completions','OPENAI_API_KEY','compatible'],
 anthropic:['https://api.anthropic.com/v1/messages','ANTHROPIC_API_KEY','anthropic'],
 gemini:['https://generativelanguage.googleapis.com/v1beta','GEMINI_API_KEY','gemini'],
 mistral:['https://api.mistral.ai/v1/chat/completions','MISTRAL_API_KEY','compatible'],
 deepseek:['https://api.deepseek.com/chat/completions','DEEPSEEK_API_KEY','compatible'],
 groq:['https://api.groq.com/openai/v1/chat/completions','GROQ_API_KEY','compatible'],
 openrouter:['https://openrouter.ai/api/v1/chat/completions','OPENROUTER_API_KEY','compatible'],
 together:['https://api.together.xyz/v1/chat/completions','TOGETHER_API_KEY','compatible'],
 fireworks:['https://api.fireworks.ai/inference/v1/chat/completions','FIREWORKS_API_KEY','compatible'],
 ollama:['http://127.0.0.1:11434/v1/chat/completions',null,'compatible'],
 lmstudio:['http://127.0.0.1:1234/v1/chat/completions',null,'compatible'],
 xai:['https://api.x.ai/v1/chat/completions','XAI_API_KEY','compatible'],
 nvidia:['https://integrate.api.nvidia.com/v1/chat/completions','NVIDIA_API_KEY','nvidia']
}).map(([id,[endpoint,credential,adapter]])=>[id,Object.freeze({endpoint,credential,adapter})])));
