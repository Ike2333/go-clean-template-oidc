import { createContext, useContext } from 'react';
import type { ChangeMeReq, LoginReq, ProviderEnrollment, ProviderLogin, MeResp, PasswordChangeReq } from '../lib/api-types';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

export interface AuthContextValue {
  status: AuthStatus;
  user: MeResp | null;
  login: (values: LoginReq | ProviderLogin) => Promise<void | ProviderEnrollment>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<boolean>;
  reloadUser: () => Promise<MeResp>;
  updateProfile: (values: ChangeMeReq) => Promise<MeResp>;
  changePassword: (values: PasswordChangeReq) => Promise<void>;
  /** Switches the active organization and reloads permissions for the new domain. */
  switchOrganization: (organizationId: number) => Promise<MeResp>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
