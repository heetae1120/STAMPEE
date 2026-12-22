import { createContext } from 'react';
import type { Actor } from '../phase02/model';

// Display only. The server still decides membership, onboarding and MFA on every request.
export type AuthNavigation = {privateBeta?: boolean;betaEvidence?:boolean;role: Actor['role'] | null; signupEnabled: boolean; trialCampaigns?: boolean};
export const AuthNav = createContext<AuthNavigation | undefined>(undefined);

export function signupRole(query: URLSearchParams) {
  const values = query.getAll('role');
  const role = values[0];
  return values.length === 1 && (role === 'business' || role === 'reviewer') ? role : null;
}
