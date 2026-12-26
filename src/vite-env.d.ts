/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Main ShivAi API base, e.g. https://staging.nodejs.callshivai.com/api/v1 */
  readonly SHIVAI_API_URL?: string;
  /** Older name, still read as a fallback */
  readonly VITE_SHIVAI_API_URL?: string;
  /** "1" only in the build that tests/outreach-ui.cjs and tests/outreach-team-ui.cjs use. */
  readonly VITE_OUTREACH_EXAMPLE?: string;
}
