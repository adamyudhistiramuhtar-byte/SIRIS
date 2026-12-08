import { config } from 'dotenv';
import { z } from 'zod';

// Muat .env jika file ada
config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z
    .string()
    .transform((val) => parseInt(val, 10))
    .pipe(z.number().min(1).max(65535))
    .default('3001'),
  DATABASE_URL: z.string().optional().default(''),
  SIRIS_UJI_AUTH_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  SIRIS_SESSION_COOKIE_SECURE: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
  SIRIS_SESSION_TTL_HOURS: z
    .string()
    .default('8')
    .transform((value) => Number(value))
    .pipe(z.number().int().min(1).max(24)),
  ALLOWED_ORIGIN: z.string().default('http://localhost:5173'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  APP_TIMEZONE: z.string().default('Asia/Jakarta'),
  API_PREFIX: z.string().default('/api/v1'),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(override?: Record<string, string | undefined>): Env {
  const source = override || process.env;
  const result = envSchema.safeParse(source);

  if (!result.success) {
    const errorDetails = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Environment validation failed:\n${errorDetails}`);
  }

  const parsed = result.data;
  if (parsed.NODE_ENV === 'production' && parsed.SIRIS_UJI_AUTH_ENABLED) {
    throw new Error('Autentikasi akun UJI tidak boleh diaktifkan pada production.');
  }
  if (parsed.ALLOWED_ORIGIN === '*') {
    throw new Error('ALLOWED_ORIGIN tidak boleh wildcard saat credential cookie digunakan.');
  }
  return parsed;
}

export const env = loadEnv();
