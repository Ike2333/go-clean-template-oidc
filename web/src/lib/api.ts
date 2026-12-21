import { translate as tr } from '../i18n';
import type {
  ApiPermissionResp,
  ChangeMeReq,
  EnableStatus,
  LoginLogQuery,
  LoginLogResp,
  LoginReq,
  MeResp,
  OidcProvider, ProviderEnrollment, ProviderLink, ProviderLogin, ProviderSettings,
  OidcClient,
  OidcClientPage,
  OidcClientReq,
  MonitorHistoryResp,
  ApiFrequencyBucket,
  ApiHotEndpoint,
  MonitorOverviewResp,
  MonitorRuntime,
  OrganizationCreateReq,
  OrganizationResp,
  OrganizationTreeNode,
  OrganizationUpdateReq,
  PageResp,
  PasswordChangeReq,
  PermissionQuery,
  PresignedUpload,
  ProblemDetail,
  RegisterReq,
  RoleCreateReq,
  RolePageResp,
  RoleQuery,
  RoleResp,
  RoleUpdateReq,
  SwitchOrganizationReq,
  SysUserCreateReq,
  SysUserQuery,
  SysUserResp,
  SysUserUpdateReq,
  Task, TaskStatus, TaskInput, Translation, TranslationInput,
  TokenResp,
  UsernameAvailabilityResp,
} from './api-types';
import { organizationStore } from './organization';
import { sessionStore } from './session';
import {
  broadcastLogout,
  broadcastSession,
  syncSessionFromPeers,
  withRefreshLock,
} from './session-sync';

export const API_PREFIX = '/v1';
const devOrigin = import.meta.env.DEV && window.location.hostname === 'web.127.0.0.1.nip.io'
  ? window.location.origin.replace('://web.', '://api.')
  : '';
const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? devOrigin).replace(/\/+$/, '').replace(/\/(?:v1|api)$/, '');
let refreshPromise: Promise<boolean> | null = null;

export class ApiError extends Error {
  readonly status: number;
  /** Server-provided detail, kept for debugging only. Never render it directly. */
  readonly detail: string | null;
  /** Problem `type`, normally the request path or a `urn:jwt-bms:problem:*` identifier. */
  readonly type: string | null;

  constructor(message: string, status = 0, detail: string | null = null, type: string | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.type = type;
  }
}

interface ApiOptions {
  method?: string;
  body?: unknown;
  headers?: HeadersInit;
  signal?: AbortSignal;
}

function apiUrl(path: string) {
  const prefixed = path === API_PREFIX || path.startsWith(`${API_PREFIX}/`) ? path : `${API_PREFIX}${path}`;
  return `${API_BASE}${prefixed}`;
}

async function parseProblem(response: Response): Promise<ProblemDetail | null> {
  try {
    const contentType = response.headers.get('Content-Type') ?? '';
    if (!contentType.includes('json')) return null;
    return (await response.json()) as ProblemDetail;
  } catch {
    return null;
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const problem = await parseProblem(response);
  // The UI catalog maps status + type to a local message. The server detail is
  // preserved on ApiError for debugging, but is never used as user-facing text.
  return new ApiError(
    statusMessage(response.status),
    response.status,
    problem?.detail ?? null,
    problem?.type ?? null,
  );
}

function statusMessage(status: number): string {
  if (status === 400) return tr('提交的信息不合法，请检查后重试。');
  if (status === 401) return tr('登录状态已失效，请重新登录。');
  if (status === 403) return tr('当前账号没有访问该资源的权限。');
  if (status === 404) return tr('请求的资源不存在。');
  if (status === 409) return tr('数据冲突，请刷新后重试。');
  if (status === 429) return tr('操作过于频繁，请稍后再试。');
  if (status >= 500) return tr('服务暂时不可用，请稍后重试。');
  return tr('请求失败（HTTP {status}）', { status });
}

function buildBody(options: ApiOptions, headers: Headers): BodyInit | undefined {
  if (options.body === undefined) return undefined;
  if (
    typeof options.body === 'string' ||
    options.body instanceof FormData ||
    options.body instanceof URLSearchParams ||
    options.body instanceof Blob
  ) {
    return options.body;
  }
  headers.set('Content-Type', 'application/json');
  return JSON.stringify(options.body);
}

async function request(path: string, options: ApiOptions, attachAuth: boolean) {
  const headers = new Headers(options.headers);
  if (attachAuth) {
    const token = sessionStore.get()?.accessToken;
    if (token) headers.set('Authorization', `Bearer ${token}`);
    // 组织是请求级上下文, 不再编码进 access_token.
    const organizationId = organizationStore.get();
    if (organizationId !== null) headers.set('X-Organization-Id', String(organizationId));
  }
  const body = buildBody(options, headers);
  try {
    return await fetch(apiUrl(path), {
      method: options.method ?? 'GET',
      headers,
      body,
      signal: options.signal,
      credentials: 'include',
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(tr('无法连接后端服务，请检查 API 地址和 HTTPS 证书。'));
  }
}

async function parseJson<T>(response: Response): Promise<T> {
  if (response.status === 204 || response.status === 205) return undefined as T;
  // 部分接口(如 POST /me)成功时返回 200 但没有响应体, 不能直接调用 response.json().
  const body = await response.text();
  if (!body) return undefined as T;
  return JSON.parse(body) as T;
}

/**
 * Refreshes the access token. Concurrent callers in this tab share one promise,
 * and concurrent tabs coordinate via Web Locks + BroadcastChannel so a rotating
 * refresh token is never submitted twice across tabs (reuse detection would
 * revoke the whole token chain).
 */
export function refreshAccessToken(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;

  const tokenBeforeWait = sessionStore.get()?.accessToken ?? null;
  refreshPromise = withRefreshLock(async () => {
    try {
      if (await syncSessionFromPeers(tokenBeforeWait)) {
        return true;
      }

      let response: Response;
      try {
        response = await fetch(apiUrl('/auth/refresh'), {
          method: 'POST',
          credentials: 'include',
        });
      } catch {
        // Keep the in-memory session on transient network errors.
        return false;
      }

      if (!response.ok) {
        sessionStore.clear();
        broadcastLogout();
        return false;
      }

      const token = (await response.json()) as TokenResp;
      sessionStore.set(token.accessToken, token.expiresIn);
      const updated = sessionStore.get();
      if (updated) broadcastSession(updated);
      return true;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  });

  return refreshPromise;
}

export async function apiFetch<T>(path: string, options: ApiOptions = {}, retry = true): Promise<T> {
  const usedToken = sessionStore.get()?.accessToken ?? null;
  const response = await request(path, options, true);

  if (response.status === 401 && retry) {
    const latestToken = sessionStore.get()?.accessToken ?? null;
    if (latestToken && latestToken !== usedToken) {
      return apiFetch<T>(path, options, false);
    }
    const refreshed = await refreshAccessToken();
    if (refreshed) return apiFetch<T>(path, options, false);
    throw await toApiError(response);
  }

  if (response.status === 401) {
    sessionStore.clear();
  }
  if (!response.ok) throw await toApiError(response);
  return parseJson<T>(response);
}

export async function login(values: LoginReq): Promise<TokenResp> {
  // 登录后由 /me 决定默认组织; 不沿用上一次会话遗留的组织头.
  organizationStore.clear();
  const response = await request('/auth/login', { method: 'POST', body: values }, false);
  if (!response.ok) throw await toApiError(response);
  const token = await parseJson<TokenResp>(response);
  acceptToken(token);
  return token;
}

function acceptToken(token: TokenResp) {
  sessionStore.set(token.accessToken, token.expiresIn);
  const updated = sessionStore.get();
  if (updated) broadcastSession(updated);
}

export function listProviders() {
  return apiFetch<OidcProvider[]>('/oidc-provider');
}

export function saveProvider(settings: ProviderSettings, clientSecret: string) {
  const update = Boolean(settings.revision);
  const path = update ? `/oidc-provider/${encodeURIComponent(settings.providerId)}` : '/oidc-provider';
  return apiFetch<void>(path, { method: update ? 'PUT' : 'POST', body: { ...settings, clientSecret } });
}

export function deleteProvider(id: string) {
  return apiFetch<void>(`/oidc-provider/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function providerLinks(signal: AbortSignal) {
  const response = await request('/auth/providers', { signal }, false);
  if (!response.ok) throw await toApiError(response);
  return parseJson<ProviderLink[]>(response);
}

export async function startProviderLogin(id: string) {
  const response = await request(`/auth/providers/${encodeURIComponent(id)}/start`, { method: 'POST' }, false);
  if (!response.ok) throw await toApiError(response);
  return parseJson<{ url: string; state: string }>(response);
}

export async function providerLogin({ providerId, ...body }: ProviderLogin) {
  const step = 'code' in body ? 'callback' : 'complete';
  const path = `/auth/providers/${encodeURIComponent(providerId)}/${step}`;
  const response = await request(path, { method: 'POST', body }, false);
  if (!response.ok) throw await toApiError(response);
  if (response.status === 202) return parseJson<ProviderEnrollment>(response);
  organizationStore.clear();
  acceptToken(await parseJson<TokenResp>(response));
}

export async function register(values: RegisterReq): Promise<void> {
  const response = await request('/auth/register', { method: 'POST', body: values }, false);
  if (!response.ok) throw await toApiError(response);
}

/** Registration and administration check the same username constraint. */
export function checkUsernameAvailability(username: string) {
  const search = queryString({ username });
  return apiFetch<UsernameAvailabilityResp>(`/auth/username-available${search}`);
}

export async function logout(): Promise<void> {
  const token = sessionStore.get()?.accessToken;
  try {
    await request(
      '/auth/logout',
      {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      },
      false,
    );
  } catch {
    // Logging out locally still matters when the network is unavailable.
  } finally {
    sessionStore.clear();
    organizationStore.clear();
    broadcastLogout();
  }
}

/**
 * Reads the signed-in user together with the active organization context.
 * A stale persisted organization (for example a disabled or deleted one) is
 * cleared and retried once without the header, so the UI can recover to the
 * server-side default organization instead of getting stuck on a 403.
 */
export async function getMe(): Promise<MeResp> {
  try {
    return await apiFetch<MeResp>('/me');
  } catch (error) {
    if (error instanceof ApiError && error.status === 403 && organizationStore.get() !== null) {
      organizationStore.clear();
      return apiFetch<MeResp>('/me');
    }
    throw error;
  }
}

export function updateMe(values: ChangeMeReq) {
  return apiFetch<MeResp>('/me', { method: 'PUT', body: values });
}

export function changePassword(values: PasswordChangeReq) {
  return apiFetch<void>('/me', { method: 'POST', body: values });
}

export function uploadAvatar(blob: Blob) {
  return uploadImage(blob, '/me/avatar/presign', '/me/avatar/confirm');
}

export function removeAvatar() {
  return apiFetch<void>('/me/avatar', { method: 'DELETE' });
}

export function uploadOrganizationLogo(organizationId: number, blob: Blob) {
  const path = `/organization/${organizationId}/logo`;
  return uploadImage(blob, path, `${path}/confirm`);
}

export function removeOrganizationLogo(organizationId: number) {
  return apiFetch<void>(`/organization/${organizationId}/logo`, { method: 'DELETE' });
}

async function uploadImage(blob: Blob, presignPath: string, confirmPath: string): Promise<void> {
  const target = await apiFetch<PresignedUpload>(presignPath, {
    method: 'POST',
    body: { contentType: blob.type, size: blob.size },
  });
  let response: Response;
  const failureMessage = tr('图片上传失败，请稍后重试。');
  try {
    response = await fetch(target.uploadUrl, {
      method: target.method,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: target.headers,
      body: blob,
    });
  } catch {
    throw new ApiError(failureMessage);
  }
  if (!response.ok) throw new ApiError(failureMessage, response.status);
  await apiFetch<void>(confirmPath, {
    method: 'POST',
    body: { objectKey: target.objectKey },
  });
}

/**
 * Switch the active organization. The access token stays valid; the backend
 * validates the target organization and returns the new `/me` snapshot, then
 * every follow-up request carries `X-Organization-Id`.
 */
export async function switchOrganization(values: SwitchOrganizationReq): Promise<MeResp> {
  const me = await apiFetch<MeResp>('/me/organization', { method: 'POST', body: values });
  organizationStore.set(me.currentOrganization?.id ?? null);
  return me;
}

function queryString(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const serialized = search.toString();
  return serialized ? `?${serialized}` : '';
}

/**
 * Returns the complete permission catalogue. The backend generates these rows
 * from controller annotations and intentionally does not paginate them.
 */
export function listPermissions(query: PermissionQuery = {}) {
  const search = queryString({
    keyword: query.keyword,
    scopeType: query.scopeType,
    action: query.action,
  });
  return apiFetch<ApiPermissionResp[]>(`/permission${search}`);
}

export function listRolePermissionOptions() {
  return apiFetch<ApiPermissionResp[]>('/role/permission-options');
}

export function listOidcClients(pageToken?: string) {
  return apiFetch<OidcClientPage>(`/oidc-client${queryString({ pageToken })}`);
}

export function saveOidcClient(client: OidcClientReq, create: boolean) {
  const path = create ? '/oidc-client' : `/oidc-client/${encodeURIComponent(client.clientId)}`;
  return apiFetch<OidcClient>(path, { method: create ? 'POST' : 'PUT', body: client });
}

export function deleteOidcClient(clientId: string) {
  return apiFetch<void>(`/oidc-client/${encodeURIComponent(clientId)}`, { method: 'DELETE' });
}

export function listRoles(query: RoleQuery = {}) {
  const search = queryString({
    keyword: query.keyword,
    status: query.status,
    page: query.page,
    size: query.size,
  });
  return apiFetch<PageResp<RolePageResp>>(`/role${search}`);
}

export function getRole(id: number) {
  return apiFetch<RoleResp>(`/role/${id}`);
}

export function createRole(values: RoleCreateReq) {
  return apiFetch<RoleResp>('/role', { method: 'POST', body: values });
}

export function updateRole(id: number, values: RoleUpdateReq) {
  return apiFetch<RoleResp>(`/role/${id}`, { method: 'PUT', body: values });
}

export function deleteRoles(ids: number[]) {
  return apiFetch<void>('/role', { method: 'DELETE', body: { ids } });
}

export function listUsers(query: SysUserQuery = {}) {
  const search = queryString({
    keyword: query.keyword,
    status: query.status,
    page: query.page,
    size: query.size,
  });
  return apiFetch<PageResp<SysUserResp>>(`/user${search}`);
}

export function createUser(values: SysUserCreateReq) {
  return apiFetch<SysUserResp>('/user', { method: 'POST', body: values });
}

export function updateUser(id: number, values: SysUserUpdateReq) {
  return apiFetch<SysUserResp>(`/user/${id}`, { method: 'PUT', body: values });
}

export function deleteUsers(ids: number[]) {
  return apiFetch<void>('/user', { method: 'DELETE', body: { ids } });
}

export function listOrganizations(query: { keyword?: string; status?: EnableStatus } = {}) {
  const search = queryString({ keyword: query.keyword, status: query.status });
  return apiFetch<OrganizationResp[]>(`/organization${search}`);
}

export function getOrganizationTree() {
  return apiFetch<OrganizationTreeNode[]>('/organization/tree');
}

export function getOrganization(id: number) {
  return apiFetch<OrganizationResp>(`/organization/${id}`);
}

export function createOrganization(values: OrganizationCreateReq) {
  return apiFetch<OrganizationResp>('/organization', { method: 'POST', body: values });
}

export function updateOrganization(id: number, values: OrganizationUpdateReq) {
  return apiFetch<OrganizationResp>(`/organization/${id}`, { method: 'PUT', body: values });
}

export function switchOrganizationStatus(id: number, status: EnableStatus) {
  return apiFetch<OrganizationResp>(`/organization/${id}/status`, {
    method: 'PATCH',
    body: { status },
  });
}

export function deleteOrganizations(ids: number[]) {
  return apiFetch<void>('/organization', { method: 'DELETE', body: { ids } });
}

export function listLoginLogs(query: LoginLogQuery = {}) {
  const search = queryString({
    keyword: query.keyword,
    method: query.method,
    from: query.from,
    to: query.to,
    page: query.page,
    size: query.size,
  });
  return apiFetch<PageResp<LoginLogResp>>(`/login-log${search}`);
}

export function deleteLoginLogs(ids: number[]) {
  return apiFetch<void>('/login-log', { method: 'DELETE', body: { ids } });
}

export function getMonitorOverview() {
  return apiFetch<MonitorOverviewResp>('/monitor/overview');
}

export function getMonitorHistory(hours = 24) {
  return apiFetch<MonitorHistoryResp>(`/monitor/history?hours=${hours}`);
}

export function getApiFrequency() {
  return apiFetch<ApiFrequencyBucket[]>('/monitor/api-frequency');
}

export function getApiHotspots(bucketStart: string) {
  const search = queryString({ bucketStart });
  return apiFetch<ApiHotEndpoint[]>(`/monitor/api-frequency/hotspots${search}`);
}

export function getMonitorRuntime() {
  return apiFetch<MonitorRuntime>('/monitor/runtime');
}

export function listTasks(limit: number, offset: number, status?: TaskStatus) {
  return apiFetch<{ tasks: Task[]; total: number }>(`/tasks/${queryString({ limit, offset, status })}`);
}

export function getTask(id: string) {
  return apiFetch<Task>(`/tasks/${encodeURIComponent(id)}`);
}

export function createTask(body: TaskInput) {
  return apiFetch<Task>('/tasks/', { method: 'POST', body });
}

export function updateTask(id: string, body: TaskInput) {
  return apiFetch<Task>(`/tasks/${encodeURIComponent(id)}`, { method: 'PUT', body });
}

export function transitionTask(id: string, status: TaskStatus) {
  return apiFetch<Task>(`/tasks/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: { status } });
}

export function deleteTask(id: string) {
  return apiFetch<void>(`/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function translate(body: TranslationInput) {
  return apiFetch<Translation>('/translation/do-translate', { method: 'POST', body });
}

export function getTranslationHistory(limit: number, offset: number) {
  return apiFetch<{ history: Translation[]; total: number }>(`/translation/history${queryString({ limit, offset })}`);
}
