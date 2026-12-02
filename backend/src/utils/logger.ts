const SENSITIVE_PATTERNS: Array<[RegExp, string]> = [
  [/ghp_[A-Za-z0-9_]{10,}/g, 'ghp_***REDACTED***'],
  [/github_pat_[A-Za-z0-9_]{10,}/g, 'github_pat_***REDACTED***'],
  [/gho_[A-Za-z0-9_]{10,}/g, 'gho_***REDACTED***'],
  [/ghu_[A-Za-z0-9_]{10,}/g, 'ghu_***REDACTED***'],
  [/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer ***REDACTED***'],
  [/token\s*[=:]\s*[^\s,;]+/gi, 'token=***REDACTED***'],
];

export function maskSensitive(input: string): string {
  let output = input;
  for (const [pattern, replacement] of SENSITIVE_PATTERNS) {
    output = output.replace(pattern, replacement);
  }
  return output;
}

function formatLog(level: string, message: string, meta?: Record<string, unknown>): string {
  const timestamp = new Date().toISOString();
  const safeMessage = maskSensitive(message);
  if (!meta || Object.keys(meta).length === 0) {
    return `[${timestamp}] [${level}] ${safeMessage}`;
  }
  const safeMeta = maskSensitive(JSON.stringify(meta));
  return `[${timestamp}] [${level}] ${safeMessage} ${safeMeta}`;
}

export const logger = {
  info(message: string, meta?: Record<string, unknown>): void {
    console.log(formatLog('INFO', message, meta));
  },
  warn(message: string, meta?: Record<string, unknown>): void {
    console.warn(formatLog('WARN', message, meta));
  },
  error(message: string, meta?: Record<string, unknown>): void {
    console.error(formatLog('ERROR', message, meta));
  },
};
