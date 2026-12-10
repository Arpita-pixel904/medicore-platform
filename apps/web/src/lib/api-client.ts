const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export interface LiveAiResponse {
  promptVersion: string;
  degradedFallback: boolean;
  redactionCount: number;
  sanitizedPromptPreview?: string;
  answer: string;
  citations: Array<{
    sourceId: string;
    sourceType: string;
    title: string;
    snippet: string;
  }>;
  correlationId?: string;
}

export async function loginDemoUser(email: string, password: string): Promise<string | null> {
  try {
    const res = await fetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.token ?? null;
  } catch {
    return null;
  }
}

export async function fetchClinicalAiAssist(
  prompt: string,
  token: string | null
): Promise<LiveAiResponse> {
  if (!token) {
    return {
      promptVersion: 'v1.2.0-offline-preview',
      degradedFallback: true,
      redactionCount: 0,
      answer:
        'Backend API token not connected (demo preview mode). Start apps/api on port 4000 for live pgvector protocol retrieval.',
      citations: [
        {
          sourceId: 'SOP-CARDIO-01',
          sourceType: 'PROTOCOL',
          title: 'Adult Hypertension Outpatient Management',
          snippet: 'Target clinic BP < 130/80 mmHg. Initiate Amlodipine 5mg or ACEi/ARB.',
        },
      ],
    };
  }

  const res = await fetch(`${API_BASE}/api/v1/ai/clinical-assist`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ prompt }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Request blocked by policy' }));
    throw new Error(err.error || `API Error ${res.status}`);
  }

  return res.json();
}