export class SafeApiError extends Error {
  constructor(
    public status: number,
    public userMessage: string,
    public correlationId: string
  ) {
    super(userMessage);
    this.name = 'SafeApiError';
  }
}

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const correlationId =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `req-${Date.now()}`;

  const response = await fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Correlation-ID': correlationId,
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    const safeMessages: Record<number, string> = {
      400: 'Invalid input provided. Please check your entries and try again.',
      401: 'Session expired or unauthenticated. Please sign in again.',
      403: 'Access restricted: your role or patient care relationship does not authorize this record.',
      404: 'The requested clinical or operational record was not found.',
      503: 'Service is temporarily unavailable. Standard hospital workflows remain operational.',
    };

    throw new SafeApiError(
      response.status,
      safeMessages[response.status] ?? 'An unexpected system error occurred. Reference ID has been logged.',
      correlationId
    );
  }

  return response.json() as Promise<T>;
}