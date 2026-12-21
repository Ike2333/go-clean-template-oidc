import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import {
  changePassword as changePasswordRequest,
  getMe,
  login as loginRequest,
  providerLogin,
  logout as logoutRequest,
  refreshAccessToken,
  switchOrganization as switchOrganizationRequest,
  updateMe,
} from '../lib/api';
import type { ChangeMeReq, LoginReq, ProviderLogin, MeResp, PasswordChangeReq } from '../lib/api-types';
import { organizationStore } from '../lib/organization';
import { sessionStore } from '../lib/session';
import { broadcastLogout, initSessionSync, REFRESH_LEEWAY_MS } from '../lib/session-sync';
import { queryClient } from '../lib/query-client';
import { AuthContext } from './auth-context';
import type { AuthStatus, AuthContextValue } from './auth-context';

export function AuthProvider({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(sessionStore.subscribe, sessionStore.get, sessionStore.get);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<MeResp | null>(null);

  const becomeAnonymous = useCallback(() => {
    // Drop cached management data so a different account never sees the
    // previous session's roles, users or permissions in the UI.
    queryClient.clear();
    organizationStore.clear();
    setUser(null);
    setStatus('anonymous');
  }, []);

  useEffect(() => {
    initSessionSync();
    let active = true;

    async function bootstrap() {
      const refreshed = await refreshAccessToken();
      if (!active) return;
      if (!refreshed) {
        setStatus('anonymous');
        return;
      }
      try {
        const me = await getMe();
        if (!active) return;
        // /me 会校验持久化的组织头是否仍然有效; 无效时 API 层已回退到默认组织.
        organizationStore.set(me.currentOrganization?.id ?? null);
        setUser(me);
        setStatus('authenticated');
      } catch {
        await logoutRequest();
        if (!active) return;
        becomeAnonymous();
      }
    }

    void bootstrap();
    return () => {
      active = false;
    };
  }, [becomeAnonymous]);

  // A failed refresh clears the session store; reflect that in the UI immediately.
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- external store drives auth status
    if (status === 'authenticated' && snapshot === null) becomeAnonymous();
  }, [snapshot, status, becomeAnonymous]);

  useEffect(() => {
    if (!snapshot) return;
    const delay = Math.max(10_000, Math.min(snapshot.expiresAt - Date.now() - REFRESH_LEEWAY_MS, 2_147_000_000));
    const timer = window.setTimeout(() => {
      void refreshAccessToken();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [snapshot]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const current = sessionStore.get();
      if (current && Date.now() >= current.expiresAt - REFRESH_LEEWAY_MS) void refreshAccessToken();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  const login = useCallback(async (values: LoginReq | ProviderLogin) => {
    if ('providerId' in values) {
      const step = await providerLogin(values);
      if (step) return step;
    } else {
      await loginRequest(values);
    }
    try {
      const me = await getMe();
      organizationStore.set(me.currentOrganization?.id ?? null);
      queryClient.clear();
      setUser(me);
      setStatus('authenticated');
    } catch (error) {
      await logoutRequest();
      setUser(null);
      setStatus('anonymous');
      throw error;
    }
  }, []);

  const logout = useCallback(async () => {
    await logoutRequest();
    becomeAnonymous();
  }, [becomeAnonymous]);

  const refreshSession = useCallback(async () => {
    const refreshed = await refreshAccessToken();
    if (!refreshed && sessionStore.get() === null) becomeAnonymous();
    return refreshed;
  }, [becomeAnonymous]);

  const reloadUser = useCallback(async () => {
    const me = await getMe();
    // /me 会校验当前组织是否仍然可用; 同步持久化的组织 ID, 避免刷新后请求头仍是旧值.
    organizationStore.set(me.currentOrganization?.id ?? null);
    setUser(me);
    return me;
  }, []);

  const updateProfile = useCallback(async (values: ChangeMeReq) => {
    const me = await updateMe(values);
    setUser(me);
    return me;
  }, []);

  const changePassword = useCallback(async (values: PasswordChangeReq) => {
    await changePasswordRequest(values);
    // 密码修改成功后服务端会吊销该用户全部平台令牌与 Hydra 会话；调用退出接口同步清除浏览器 HttpOnly Cookie，
    // 再清理本地状态并广播通知其他标签页登出。
    await logoutRequest();
    sessionStore.clear();
    broadcastLogout();
    becomeAnonymous();
  }, [becomeAnonymous]);

  const switchOrganization = useCallback(async (organizationId: number) => {
    const me = await switchOrganizationRequest({ organizationId });
    // 组织切换改变了角色与权限的生效范围, 清空缓存后直接使用服务端返回的 /me.
    queryClient.clear();
    setUser(me);
    setStatus('authenticated');
    return me;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      login,
      logout,
      refreshSession,
      reloadUser,
      updateProfile,
      changePassword,
      switchOrganization,
    }),
    [status, user, login, logout, refreshSession, reloadUser, updateProfile, changePassword, switchOrganization],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
