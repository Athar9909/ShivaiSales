import type {Offer} from './types';

/** The closing under every email. The server sends these same lines (sales/outreach/signature.ts in the backend). */
export function signature(o: Offer): string {
  const lines = [o.sender_name, o.sender_title, o.company, o.phone && 'Phone: ' + o.phone, o.email && 'Email: ' + o.email, o.website && 'Website: ' + o.website.replace(/^https?:\/\//i, '').replace(/\/$/, ''), o.address && 'Address: ' + o.address, o.registration && 'Registration: ' + o.registration].map(x => x?.trim()).filter(Boolean);
  return ['Kind regards,', '', ...lines].join('\n').trim();
}
/** What a reader needs to see that a real company wrote to them. */
export const profileMissing = (o: Offer) => ([['sender_name', 'sender name'], ['company', 'company name'], ['address', 'address'], ['phone', 'phone'], ['website', 'website']] as const).filter(([key]) => !o[key]?.trim()).map(([, label]) => label);
