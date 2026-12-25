import type { ZodError } from 'zod';

export function issuesFromZod(error: ZodError): Record<string, string> {
  const next: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    if (!next[key]) {
      next[key] = issue.message;
    }
  }
  return next;
}

export const MONEY = /^\d{1,10}(\.\d{1,2})?$/;
export const WHOLE = /^\d+$/;
