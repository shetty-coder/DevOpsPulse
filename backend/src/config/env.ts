import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load workspace root .env if present, then backend .env
export const WORKSPACE_ROOT = path.resolve(__dirname, '..', '..', '..');
dotenv.config({ path: path.join(WORKSPACE_ROOT, '.env') });
dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().default('file:./devopspulse.db'),
  GITHUB_OWNER: z.string().optional().default(''),
  GITHUB_REPO: z.string().optional().default(''),
  GITHUB_TOKEN: z.string().optional().default(''),
  MONITOR_BACKEND_URL: z.string().default('http://localhost:4000/api/health'),
  MONITOR_FRONTEND_URL: z.string().default('http://localhost:5173'),
  MONITOR_INTERVAL_MS: z.coerce.number().int().min(5000).default(60000),
  MONITOR_TIMEOUT_MS: z.coerce.number().int().min(500).max(30000).default(5000),
});

export type EnvConfig = z.infer<typeof envSchema>;

export const env: EnvConfig = envSchema.parse(process.env);

/**
 * Runtime server-side GitHub token store.
 * Kept strictly in memory on the backend; never serialized to API responses,
 * logs, database, or frontend bundles.
 */
let runtimeGithubToken: string = env.GITHUB_TOKEN || '';

export function getGithubToken(): string {
  return runtimeGithubToken;
}

export function setRuntimeGithubToken(token?: string): void {
  if (typeof token === 'string') {
    runtimeGithubToken = token.trim();
  }
}

export function hasGithubToken(): boolean {
  return runtimeGithubToken.length > 0;
}
