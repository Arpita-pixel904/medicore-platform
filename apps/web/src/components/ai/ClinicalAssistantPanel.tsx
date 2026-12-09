'use client';

import { useRef, useState } from 'react';
import { Bot, Send, Square, ThumbsUp, ThumbsDown, AlertTriangle, FileText } from 'lucide-react';
import { AiAssistantResponseSchema, Citation, UserRole } from '@/lib/schemas';

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  citations?: Citation[];
  degradedFallback?: boolean;
  feedback?: 'HELPFUL' | 'NOT_HELPFUL';
}

interface ClinicalAssistantPanelProps {
  role: UserRole;
  contextHint: string;
  aiEnabled?: boolean;
}

export function ClinicalAssistantPanel({
  role,
  contextHint,
  aiEnabled = true,
}: ClinicalAssistantPanelProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [prompt, setPrompt] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleCancel = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setIsStreaming(false);
      setMessages((prev) => [
        ...prev,
        {
          id: `cancel-${Date.now()}`,
          sender: 'assistant',
          text: 'Request cancelled by user. Core dashboard features remain active.',
          degradedFallback: true,
        },
      ]);
    }
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isStreaming) return;

    setErrorBanner(null);
    const userMsg: Message = { id: `u-${Date.now()}`, sender: 'user', text: trimmed };
    setMessages((prev) => [...prev, userMsg]);
    setPrompt('');

    if (!aiEnabled) {
      setMessages((prev) => [
        ...prev,
        {
          id: `fb-${Date.now()}`,
          sender: 'assistant',
          text: 'AI Assistant is disabled via system feature flag. Please use standard search and filters.',
          degradedFallback: true,
        },
      ]);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);

    try {
      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, prompt: trimmed, contextHint }),
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new Error(`AI_UNAVAILABLE_${res.status}`);
      }

      const raw = await res.json();
      const parsed = AiAssistantResponseSchema.parse(raw);

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: 'assistant',
          text: parsed.answer,
          citations: parsed.citations,
          degradedFallback: parsed.degradedFallback,
        },
      ]);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setErrorBanner(
        'AI Assistant is temporarily unavailable. You can continue all clinical and operational tasks normally.'
      );
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const recordFeedback = (id: string, feedback: 'HELPFUL' | 'NOT_HELPFUL') => {
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, feedback } : m))
    );
  };

  return (
    <aside
      aria-label="Contextual AI Assistant"
      className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Bot className="h-5 w-5 text-teal-600" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">MediCore Contextual Copilot</h2>
            <p className="text-xs text-slate-500">Scoped to {role} permissions</p>
          </div>
        </div>
      </div>

      {errorBanner && (
        <div
          role="status"
          className="mb-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{errorBanner}</span>
        </div>
      )}

      <div className="flex-1 space-y-3 overflow-y-auto pr-1 text-sm">
        {messages.length === 0 && (
          <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            Ask a role-scoped question (e.g., summarize authorized records, check hospital protocol, or search schedules).
          </p>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`rounded-lg p-3 ${
              msg.sender === 'user'
                ? 'ml-6 bg-teal-600 text-white'
                : 'mr-4 border border-slate-200 bg-slate-50 text-slate-800'
            }`}
          >
            <p className="whitespace-pre-wrap">{msg.text}</p>

            {msg.citations && msg.citations.length > 0 && (
              <div className="mt-2 space-y-1 border-t border-slate-200 pt-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Verified Sources
                </p>
                {msg.citations.map((c) => (
                  <div
                    key={c.sourceId}
                    className="flex items-start gap-1.5 rounded bg-white p-1.5 text-xs text-slate-700"
                  >
                    <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
                    <div>
                      <span className="font-medium">
                        [{c.sourceType} #{c.sourceId}] {c.title}:
                      </span>{' '}
                      <span className="text-slate-600">{c.snippet}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {msg.sender === 'assistant' && !msg.degradedFallback && (
              <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                <span>Helpful?</span>
                <button
                  type="button"
                  aria-label="Mark helpful"
                  onClick={() => recordFeedback(msg.id, 'HELPFUL')}
                  className={`rounded p-1 hover:bg-slate-200 ${
                    msg.feedback === 'HELPFUL' ? 'text-teal-700 font-semibold' : ''
                  }`}
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Mark not helpful"
                  onClick={() => recordFeedback(msg.id, 'NOT_HELPFUL')}
                  className={`rounded p-1 hover:bg-slate-200 ${
                    msg.feedback === 'NOT_HELPFUL' ? 'text-red-600 font-semibold' : ''
                  }`}
                >
                  <ThumbsDown className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      <form onSubmit={handleAsk} className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ask MediCore Copilot..."
          aria-label="AI assistant prompt"
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
        />
        {isStreaming ? (
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Cancel AI request"
            className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700"
          >
            <Square className="h-3.5 w-3.5" /> Stop
          </button>
        ) : (
          <button
            type="submit"
            aria-label="Send prompt"
            className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-2 text-xs font-medium text-white hover:bg-teal-700"
          >
            <Send className="h-3.5 w-3.5" /> Ask
          </button>
        )}
      </form>
    </aside>
  );
}