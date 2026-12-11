// errors.ts — the onError code mapper (SPEC 16.3 step 7). Pure: it logs the error's name and the code it chose, never
// the message, the stack, the input or the approval, and returns a safe engine code as the stream's error text:
//   approval_invalid  an approval-signature (or approval) error from the SDK
//   history_invalid   the history check refused the request (HistoryInvalid)
//   model_limit       the model provider refused for credit or rate (HTTP 402, 412 or 429, also after retries); the page
//                     shows the lock's limit line for it
//   turn_error        anything else
export type ErrorCode = 'approval_invalid' | 'history_invalid' | 'model_limit' | 'turn_error';

export class HistoryInvalid extends Error {
  override name = 'HistoryInvalid';
}

export function errorCode(error: unknown): ErrorCode {
  const name = String((error as { name?: unknown } | null)?.name ?? '');
  if (error instanceof HistoryInvalid || name === 'HistoryInvalid') return 'history_invalid';
  if (/ToolApproval/.test(name)) return 'approval_invalid';
  const e = error as { statusCode?: unknown; lastError?: { statusCode?: unknown } } | null;
  const status = e?.statusCode ?? e?.lastError?.statusCode;
  if (status === 402 || status === 412 || status === 429) return 'model_limit';
  return 'turn_error';
}

export function onErrorFor(log?: (r: { event: string; name?: string; code?: string }) => void) {
  return (error: unknown): string => {
    const code = errorCode(error);
    log?.({ event: 'stream-error', name: String((error as { name?: unknown } | null)?.name ?? 'Error').slice(0, 80), code });
    return code;
  };
}
