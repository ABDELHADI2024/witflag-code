// Mission 08 (M08-A01): chat/conversation state and actions moved verbatim
// out of App.tsx into a dedicated hook. Streaming, cancellation, provider
// key configuration and conversation persistence behave exactly as before
// (LOT 2 contract); App keeps only the cross-cutting error channel.
import { useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { Message as ChatMessage } from "../../../../packages/providers/src/index.ts";

export interface ChatModel {
  prompt: string;
  setPrompt: (v: string) => void;
  chatReply: string;
  providerKey: string;
  setProviderKey: (v: string) => void;
  providerConfigured: boolean;
  setProviderConfigured: Dispatch<SetStateAction<boolean>>;
  storedEndpoint: string;
  setStoredEndpoint: (v: string) => void;
  chatProviderId: string;
  setChatProviderId: (v: string) => void;
  chatModelId: string;
  setChatModelId: (v: string) => void;
  chatEndpoint: string;
  setChatEndpoint: (v: string) => void;
  inputRate: string;
  setInputRate: (v: string) => void;
  outputRate: string;
  setOutputRate: (v: string) => void;
  chatImages: NonNullable<ChatMessage["images"]>;
  setChatImages: Dispatch<SetStateAction<NonNullable<ChatMessage["images"]>>>;
  streaming: boolean;
  history: ChatMessage[];
  tokenNote: string;
  continuityNote: string;
  copiedKey: string;
  sendChat: () => Promise<void>;
  cancelChat: () => void;
  newConversation: () => void;
  configureProvider: () => Promise<void>;
  attachImages: (files: FileList | null) => Promise<void>;
  copyTextDesktop: (text: string, key: string) => Promise<void>;
  lastCodeBlock: (text: string) => string | null;
  refreshKeyStatus: () => Promise<void>;
  // Workspace lifecycle helpers (called by App.open()).
  resetForWorkspace: () => void;
  restoreConversation: (saved: { messages: ChatMessage[]; route: { providerId: string; modelId: string } }) => void;
  loadUsageNote: () => Promise<void>;
}

export function useChat(setError: (message: string) => void): ChatModel {
  const [prompt, setPrompt] = useState("");
  const [chatReply, setChatReply] = useState("");
  const [providerKey, setProviderKey] = useState("");
  const [providerConfigured, setProviderConfigured] = useState(false);
  const [storedEndpoint, setStoredEndpoint] = useState("");
  const [copiedKey, setCopiedKey] = useState("");
  const [chatProviderId, setChatProviderId] = useState("synthetic");
  const [chatModelId, setChatModelId] = useState("fixture");
  const [chatEndpoint, setChatEndpoint] = useState("");
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [tokenNote, setTokenNote] = useState("");
  const [continuityNote, setContinuityNote] = useState("");
  const [chatImages, setChatImages] = useState<NonNullable<ChatMessage["images"]>>([]);
  const [inputRate, setInputRate] = useState("");
  const [outputRate, setOutputRate] = useState("");
  const activeChat = useRef<string>("");

  async function copyTextDesktop(text: string, key: string) { try { try { await navigator.clipboard.writeText(text); } catch { const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); if (!ok) throw Error("copy rejected"); } setCopiedKey(key); } catch { setCopiedKey(""); setError("Copy failed: clipboard unavailable."); } }
  function lastCodeBlock(text: string): string | null { const blocks = [...text.matchAll(/```[^\n]*\n([\s\S]*?)\n```/g)]; return blocks.length ? blocks[blocks.length - 1][1] : null; }

  async function attachImages(files: FileList | null) {
    if (!files?.length) return;
    if (chatProviderId === "synthetic") { setError("Images require a configured multimodal provider."); return; }
    const selected = Array.from(files);
    if (chatImages.length + selected.length > 4 || selected.some(file => !["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size < 1 || file.size > 2097152)) { setError("Attach up to four PNG, JPEG or WEBP images (2 MiB each)."); return; }
    try {
      const images = await Promise.all(selected.map(async file => { const bytes = new Uint8Array(await file.arrayBuffer()); let binary = ""; for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768)); return { mediaType: file.type as "image/png" | "image/jpeg" | "image/webp", data: btoa(binary) }; }));
      setChatImages(old => [...old, ...images]); setError("");
    } catch { setError("Image could not be read."); }
  }

  // LOT 2: progressive streaming with real cancellation. Conversation history
  // is persisted inside the selected workspace and restored only for that workspace.
  async function sendChat() {
    if (!prompt.trim() || streaming) return;
    const userMsg: ChatMessage = { role: "user", content: prompt, ...(chatImages.length ? { images: chatImages } : {}) };
    const messages = [...history, userMsg], model = chatModelId.trim() || "default";
    const inRate = Number(inputRate), outRate = Number(outputRate);
    const pricing = inputRate.trim() && outputRate.trim() && Number.isFinite(inRate) && Number.isFinite(outRate) && inRate >= 0 && outRate >= 0 ? { inputMicrosPerMillion: Math.round(inRate * 1000000), outputMicrosPerMillion: Math.round(outRate * 1000000) } : undefined;
    setHistory(messages); setPrompt(""); setChatImages([]); setChatReply(""); setTokenNote(""); setContinuityNote(""); setStreaming(true); setError("");
    try { await window.witflag.conversationSave(messages, chatProviderId, model); } catch { setError("Conversation could not be saved; request was not sent."); setStreaming(false); return; }
    if (chatProviderId === "synthetic") {
      try { const r = await window.witflag.providerChat(prompt); const completed = [...messages, { role: "assistant" as const, content: r.text }]; setChatReply(r.text); setHistory(completed); await window.witflag.conversationSave(completed, chatProviderId, model); }
      catch { setError("Chat failed: synthetic pipeline unavailable."); }
      finally { setStreaming(false); }
      return;
    }
    if (!chatEndpoint.trim()) { setError("Endpoint required for a compatible provider."); setStreaming(false); return; }
    const chatId = crypto.randomUUID(); activeChat.current = chatId;
    let usage: { inputTokens: number; outputTokens: number } | undefined, settled = false, off = () => { };
    const finish = new Promise<string>((resolve, reject) => {
      off = window.witflag.onChatEvent(data => {
        if (!data || data.chatId !== chatId || settled) return;
        const ev = data.event;
        if (ev.type === "text") setChatReply(ev.text);
        else if (ev.type === "usage") usage = { inputTokens: ev.inputTokens, outputTokens: ev.outputTokens };
        else if (ev.type === "tool") setTokenNote(`Tool ${ev.toolId}: ${ev.status}`);
        else if (ev.type === "continuity") setContinuityNote(`SMCE ${ev.status}: ${ev.from.providerId}/${ev.from.modelId} → ${ev.to.providerId}/${ev.to.modelId} · ${ev.reason}`);
        else if (ev.type === "done") { settled = true; off(); const completed = ev.transcript ?? [...messages, { role: "assistant" as const, content: ev.text }]; setChatReply(ev.text); setHistory(completed); if (ev.usage) { const cost = ev.usage.costMicros === undefined || ev.usage.costMicros === null ? "cost unpriced" : `request ${(ev.usage.costMicros / 1000000).toFixed(6)} USD`; const session = ev.usage.sessionCostMicros === undefined || ev.usage.sessionCostMicros === null ? "session total incomplete" : `session ${(ev.usage.sessionCostMicros / 1000000).toFixed(6)} USD`; const workspaceCost = ev.usage.workspaceCostMicros === undefined || ev.usage.workspaceCostMicros === null ? "workspace total incomplete" : `workspace ${(ev.usage.workspaceCostMicros / 1000000).toFixed(6)} USD`; setTokenNote(`tokens: ${ev.usage.inputTokens} in / ${ev.usage.outputTokens} out · ${cost} · ${session} · ${workspaceCost}`); } window.witflag.conversationSave(completed, chatProviderId, model).catch(() => setError("Reply received but conversation history could not be saved.")); resolve(ev.text); }
        else if (ev.type === "error") { settled = true; off(); reject(new Error(ev.message)); }
      });
    });
    try {
      await window.witflag.chatStart({ chatId, messages, providerId: chatProviderId, modelId: model, endpoint: chatEndpoint.trim(), ...(pricing ? { pricing } : {}) });
      await finish;
      if (usage) setTokenNote(`tokens: ${usage.inputTokens} in / ${usage.outputTokens} out`);
    } catch (e: any) {
      if (!settled) { settled = true; off(); }
      if (String(e?.message || "").includes("cancelled")) setError("Chat cancelled.");
      else setError("Chat failed: route not approved, endpoint invalid or key missing.");
    } finally { setStreaming(false); activeChat.current = ""; }
  }
  function cancelChat() { if (activeChat.current) window.witflag.chatCancel(activeChat.current).catch(() => { }); }
  function newConversation() { if (streaming) return; setHistory([]); setChatReply(""); setTokenNote(""); setContinuityNote(""); window.witflag.conversationSave([], chatProviderId, chatModelId.trim() || "default").catch(() => setError("Could not clear persisted conversation.")); }
  async function configureProvider() {
    const localServer = chatProviderId === "ollama" || chatProviderId === "lm-studio";
    if ((!providerKey.trim() && !localServer) || !chatProviderId.trim()) return;
    if (chatProviderId !== "synthetic" && !chatEndpoint.trim()) { setError("Endpoint required to bind the key to an approved destination."); return; }
    try {
      const endpoint = chatProviderId === "synthetic" ? "" : new URL(chatEndpoint.trim()).origin;
      if (localServer && !providerKey.trim()) { setProviderConfigured(true); setStoredEndpoint(endpoint); setError(""); return; }
      const r = await window.witflag.setProviderKey(chatProviderId, providerKey, endpoint);
      setProviderConfigured(r.configured); setStoredEndpoint(r.endpoint || ""); setProviderKey("");
    } catch { setError("Provider key storage unavailable. Check the endpoint URL."); }
  }
  async function refreshKeyStatus() { try { const s = await window.witflag.providerKeyStatus(chatProviderId); setProviderConfigured(s.configured); setStoredEndpoint(s.endpoint || ""); } catch { setProviderConfigured(false); setStoredEndpoint(""); } }
  useEffect(() => { refreshKeyStatus(); }, [chatProviderId]);

  // Workspace lifecycle helpers (moved out of App.open(), behaviour unchanged).
  function resetForWorkspace() { setHistory([]); setChatReply(""); setTokenNote(""); setContinuityNote(""); activeChat.current = ""; setStreaming(false); }
  function restoreConversation(saved: { messages: ChatMessage[]; route: { providerId: string; modelId: string } }) { setHistory(saved.messages); setChatProviderId(saved.route.providerId); setChatModelId(saved.route.modelId); }
  async function loadUsageNote() { const totals = await window.witflag.providerUsage().catch(() => undefined); if (totals?.session) { const t = totals.session; const cost = t.costMicros === null ? "cost incomplete" : (t.costMicros / 1000000).toFixed(6) + " USD"; setTokenNote(`Session usage: ${t.inputTokens} in / ${t.outputTokens} out · ${cost}`); } }

  return {
    prompt, setPrompt, chatReply, providerKey, setProviderKey, providerConfigured, setProviderConfigured, storedEndpoint, setStoredEndpoint,
    chatProviderId, setChatProviderId, chatModelId, setChatModelId, chatEndpoint, setChatEndpoint,
    inputRate, setInputRate, outputRate, setOutputRate, chatImages, setChatImages,
    streaming, history, tokenNote, continuityNote, copiedKey,
    sendChat, cancelChat, newConversation, configureProvider, attachImages, copyTextDesktop, lastCodeBlock, refreshKeyStatus,
    resetForWorkspace, restoreConversation, loadUsageNote,
  };
}