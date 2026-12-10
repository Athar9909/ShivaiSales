/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Main ShivAi API base, e.g. https://staging.nodejs.callshivai.com/api/v1 */
  readonly VITE_SHIVAI_API_URL?: string;
  /** Catalogue id of the "Sales Automation CRM" app in the ShivAi App catalog */
  readonly VITE_SHIVAI_SALES_APP_ID?: string;
}
