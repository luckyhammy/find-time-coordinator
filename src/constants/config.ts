/**
 * App configuration and API keys.
 *
 * Where to set your OpenAI (or other AI) API key:
 *
 * 1. Environment variable (recommended for production):
 *    - Create a .env file in the project root (add .env to .gitignore).
 *    - Set: EXPO_PUBLIC_OPENAI_API_KEY=sk-your-key-here
 *    - With Expo, EXPO_PUBLIC_* vars are available at build time as process.env.EXPO_PUBLIC_OPENAI_API_KEY.
 *
 * 2. Or set directly here for local development only (do not commit real keys):
 *    - Uncomment and set OPENAI_API_KEY below.
 */

// Read from env (when using expo with EXPO_PUBLIC_ vars or a dotenv plugin)
const getEnv = (key: string): string | undefined => {
  if (typeof process !== 'undefined' && process.env && key in process.env) {
    return (process.env as Record<string, string>)[key];
  }
  return undefined;
};

/** OpenAI API key. Used only if you enable real LLM in jobsiteExtractor or findtimePlanner. */
export const OPENAI_API_KEY =
  getEnv('EXPO_PUBLIC_OPENAI_API_KEY') ?? getEnv('OPENAI_API_KEY') ?? '';

/** Whether a real LLM backend is configured (key present). */
export const hasOpenAIKey = (): boolean => Boolean(OPENAI_API_KEY?.trim());

/** Optional: HTTP upload endpoint override (e.g. for requestbin or local server). */
export const HTTP_UPLOAD_ENDPOINT =
  getEnv('EXPO_PUBLIC_HTTP_UPLOAD_ENDPOINT') ?? 'https://httpbin.org/post';
