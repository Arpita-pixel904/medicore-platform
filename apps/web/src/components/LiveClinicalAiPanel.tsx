'use client';

import React, { useState } from 'react';
import { fetchClinicalAiAssist, LiveAiResponse, loginDemoUser } from '../lib/api-client';

export default function LiveClinicalAiPanel() {
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<string>('Disconnected (Preview Mode)');
  const [prompt, setPrompt] = useState<string>(
    'Check hypertension protocol for MRN-1001 (+91-9820011223)'
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<LiveAiResponse | null>(null);

  async function handleConnectLiveBackend() {
    setLoading(true);
    setErrorMsg(null);
    const jwtToken = await loginDemoUser('doctor@medicore.in', 'MediCore@2026');
    if (jwtToken) {
      setToken(jwtToken);
      setAuthStatus('Authenticated as Dr. Meera Nair (DOCTOR JWT)');
    } else {
      setAuthStatus('Backend Offline — Using Local Safe Fallback');
    }
    setLoading(false);
  }

  async function handleRunAssist(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      const response = await fetchClinicalAiAssist(prompt, token);
      setResult(response);
    } catch (err) {
      setResult(null);
      setErrorMsg(err instanceof Error ? err.message : 'Clinical AI request blocked');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">
            Live Clinical AI Protocol Assistant & PII Guard
          </h3>
          <p className="text-xs text-slate-500">Status: {authStatus}</p>
        </div>
        <button
          type="button"
          onClick={handleConnectLiveBackend}
          disabled={loading}
          className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {token ? 'Re-Authenticate Live API' : 'Connect Live Backend JWT'}
        </button>
      </div>

      <form onSubmit={handleRunAssist} className="mt-4 space-y-3">
        <label className="block text-xs font-medium text-slate-700">
          Clinical Query (Try PII redaction or safety guardrail test)
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            placeholder="Ask about hospital clinical SOPs..."
          />
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50"
          >
            {loading ? 'Running...' : 'Query Grounded AI'}
          </button>
        </div>
      </form>

      {errorMsg && (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          <strong>Blocked by Clinical Safety Guard:</strong> {errorMsg}
        </div>
      )}

      {result && (
        <div className="mt-4 space-y-3 rounded-lg border border-teal-100 bg-teal-50/50 p-4 text-sm">
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded bg-teal-100 px-2 py-0.5 font-medium text-teal-800">
              Prompt: {result.promptVersion}
            </span>
            <span className="rounded bg-amber-100 px-2 py-0.5 font-medium text-amber-800">
              PII Redacted: {result.redactionCount}
            </span>
            {result.correlationId && (
              <span className="rounded bg-slate-200 px-2 py-0.5 font-mono text-slate-700">
                CID: {result.correlationId.slice(0, 8)}
              </span>
            )}
          </div>
          <p className="text-slate-800">{result.answer}</p>
          {result.citations.length > 0 && (
            <div className="space-y-1 border-t border-teal-100 pt-2 text-xs text-slate-600">
              <p className="font-semibold text-slate-700">Grounded Protocol Citations:</p>
              {result.citations.map((c) => (
                <div key={c.sourceId} className="rounded bg-white p-2 shadow-xs">
                  <span className="font-semibold text-teal-700">[{c.sourceId}]</span> {c.title} —{' '}
                  {c.snippet}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}