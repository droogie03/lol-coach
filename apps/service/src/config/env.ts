import { z } from 'zod';
import path from 'path';
import os from 'os';

const envSchema = z.object({
  PORT: z.coerce.number().default(7654),
  DB_PATH: z.string().default(path.join(os.homedir(), 'AppData', 'Roaming', 'LolCoachDesktop', 'app.db')),
  RIOT_API_KEY: z.string().default(''),
  LLM_PROVIDER: z.string().default('mock'),
  LLM_API_KEY: z.string().default(''),
  LLM_MODEL: z.string().default('gpt-4o-mini'),
  LLM_BASE_URL: z.string().optional(),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

export const env = envSchema.parse(process.env);
export type Env = z.infer<typeof envSchema>;
