'use client';

import { ShieldAlert } from 'lucide-react';

interface SafeErrorAlertProps {
  message: string;
  correlationId?: string;
}

export function SafeErrorAlert({ message, correlationId }: SafeErrorAlertProps) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900"
    >
      <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
      <div className="space-y-1">
        <p className="font-medium">{message}</p>
        {correlationId && (
          <p className="font-mono text-xs text-red-700">Reference ID: {correlationId}</p>
        )}
      </div>
    </div>
  );
}