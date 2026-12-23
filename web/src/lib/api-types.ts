export interface LoginReq {
  username: string;
  password: string;
  loginChallenge?: string;
}

export interface RegisterReq {
  username: string;
  password: string;
}

export interface TokenResp {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
}

export interface MeResp {
  privileged?: boolean;
  privilegedGrants?: string[];
  id: number;
  username: string;
  alias: string | null;
  profile: string | null;
  avatar: string | null;
  email: string | null;
  isDefaultPassword: boolean;
  /** True when the user holds role_admin. Super administrators can switch to any organization. */
  superAdmin: boolean;
  /** Organization selected for the request. */
  currentOrganization: OrganizationBrief | null;
  /** Organizations the user may switch to (all organizations for super administrators). */
  organizations: OrganizationBrief[];
  /** Effective permission codes in the current organization context. */
  permissions: string[];
}

export interface ChangeMeReq {
  alias?: string | null;
  profile?: string | null;
  avatar?: string | null;
  email?: string | null;
}

export interface PasswordChangeReq {
  originalPwd: string;
  newPwd: string;
}

export interface PresignedUpload {
  uploadUrl: string;
  method: string;
  contentType: string;
  headers: Record<string, string>;
  objectKey: string;
  expiresAt: string;
}

/**
 * RFC 9457 problem response. This project uses `type` as the request path
 * (for example `/me`) so the frontend can map status + type to a local message.
 * `detail` is for debugging only and must not be rendered directly.
 */
export interface ProblemDetail {
  status?: number;
  title?: string;
  type?: string;
  detail?: string;
}

/** Matches com.example.jwt_bms.constants.EnableStatus. */
export type EnableStatus = 'ENABLED' | 'DISABLED';

/** Matches com.example.jwt_bms.constants.ScopeType. */
export type ScopeType = 'ROLE' | 'PRIVILEGED';

/** Matches com.example.jwt_bms.constants.ApiAction. */
export type ApiAction = 'HTTP_GET' | 'HTTP_POST' | 'HTTP_PUT' | 'HTTP_DELETE' | 'HTTP_PATCH';

export interface OrganizationBrief {
  id: number;
  code: string;
  name: string;
  logo: string | null;
  description?: string | null;
  status: EnableStatus;
}

export interface OrganizationResp {
  id: number;
  code: string;
  name: string;
  logo: string | null;
  description?: string | null;
  status: EnableStatus;
  parentId: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationTreeNode {
  id: number;
  code: string;
  name: string;
  logo: string | null;
  status: EnableStatus;
  parentId: number | null;
  children: OrganizationTreeNode[];
}

export interface OrganizationCreateReq {
  code: string;
  name: string;
  status?: EnableStatus;
  parentId?: number | null;
}

export interface OrganizationUpdateReq {
  name: string;
  logo?: string | null;
  description?: string | null;
  parentId?: number | null;
}

export interface SwitchOrganizationReq {
  /** Target organization id. */
  organizationId: number;
}

export interface ApiPermissionEndpointResp {
  action: ApiAction;
  path: string;
}

/** Read-only permission declared by the server. */
export interface ApiPermissionResp {
  id: number;
  code: string;
  name: string;
  scopeType: ScopeType;
  endpoints: ApiPermissionEndpointResp[];
}

/** Page DTO produced by Spring Data's VIA_DTO page serialization. */
export interface PageResp<T> {
  content: T[];
  page: {
    size: number;
    number: number;
    totalElements: number;
    totalPages: number;
  };
}

export interface PermissionQuery {
  keyword?: string;
  scopeType?: ScopeType;
  action?: ApiAction;
}

/** Role row returned by the paginated endpoint; intentionally has no permissions. */
export interface RolePageResp {
  privileged?: boolean;
  id: number;
  name: string;
  code: string;
  description: string;
  status: EnableStatus;
  /** True when the role was disabled because its organization was disabled. */
  disabledByOrg: boolean;
  assignedToCurrentUser: boolean;
  organizationId: number | null;
  organizationName: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Role detail; permissionIds are resolved against the cached permission catalogue. */
export interface RoleResp extends Omit<RolePageResp, 'assignedToCurrentUser'> {
  permissionIds: number[];
}

export interface RoleCreateReq {
  name: string;
  code: string;
  description?: string | null;
  status?: EnableStatus;
  organizationId?: number | null;
  permissionIds?: number[];
}

export interface RoleUpdateReq {
  name: string;
  description?: string | null;
  status: EnableStatus;
  organizationId?: number | null;
  permissionIds?: number[];
}

export interface RoleQuery {
  keyword?: string;
  status?: EnableStatus;
  page?: number;
  size?: number;
}

/** Role summary embedded in a user row so the list can render assignments. */
export interface SysUserRoleBrief {
  id: number;
  name: string;
  code: string;
  status: EnableStatus;
  disabledByOrg: boolean;
  organizationId: number | null;
  organizationName: string | null;
}

export interface SysUserOrganizationBrief {
  id: number;
  code: string;
  name: string;
  logo: string | null;
  status: EnableStatus;
}

export interface SysUserResp {
  id: number;
  username: string;
  alias: string | null;
  profile: string | null;
  avatar: string | null;
  email: string | null;
  defaultPassword: boolean;
  status: EnableStatus;
  createdAt: string;
  updatedAt: string;
  organizations: SysUserOrganizationBrief[];
  roles: SysUserRoleBrief[];
}

export interface SysUserCreateReq {
  username: string;
  password: string;
  alias?: string | null;
  email?: string | null;
  avatar?: string | null;
  profile?: string | null;
  status?: EnableStatus;
  /** Only a super administrator may set memberships from the global domain. */
  roleIds?: number[];
}

export interface SysUserUpdateReq {
  alias?: string | null;
  email?: string | null;
  avatar?: string | null;
  profile?: string | null;
  status?: EnableStatus;
  password?: string;
  roleIds?: number[];
}

export interface SysUserQuery {
  keyword?: string;
  status?: EnableStatus;
  page?: number;
  size?: number;
}

/** Matches com.example.jwt_bms.constants.LoginMethod. */
export type LoginMethod = 'LOGIN' | 'OIDC' | 'REFRESH_TOKEN';

export interface LoginLogResp {
  id: number;
  userId: number;
  username: string;
  loginMethod: LoginMethod;
  loginAt: string;
  ip: string | null;
  userAgent: string | null;
}

export interface LoginLogQuery {
  keyword?: string;
  method?: LoginMethod;
  from?: string;
  to?: string;
  page?: number;
  size?: number;
}

export interface UsernameAvailabilityResp {
  username: string;
  available: boolean;
}

/** Matches feature.monitor.RuntimeSnapshot. */
export interface MonitorRuntime {
  processCpuUsage: number;
  systemCpuUsage: number;
  systemLoadAverage: number;
  heapUsedBytes: number;
  heapGoalBytes: number;
  stackBytes: number;
  goroutines: number;
  gcCycles: number;
  uptimeSeconds: number;
  availableProcessors: number;
  capturedAt: string;
}

export interface MonitorVisitorStats {
  totalVisitors: number;
  last24HoursVisitors: number;
}

export interface MonitorRequestStats {
  totalRequests: number;
  todayRequests: number;
  trackedApis: number;
}

export interface MonitorRedisRuntime {
  version: string | null;
  startedAt: string | null;
  uptimeSeconds: number | null;
  usedMemoryBytes: number | null;
  peakMemoryBytes: number | null;
  maxMemoryBytes: number | null;
  connectedClients: number | null;
  opsPerSecond: number | null;
}

export interface MonitorOverviewResp {
  visitors: MonitorVisitorStats;
  requests: MonitorRequestStats;
  runtime: MonitorRuntime;
  redis: MonitorRedisRuntime | null;
  capturedAt: string;
}

/** One of the 12 equal-width buckets aggregated by the server. */
export interface MonitorHistoryPoint {
  bucketStart: string;
  /** Successful login and refresh events in this bucket. */
  visits: number;
  /** Cumulative successful authentications at the end of this bucket. */
  totalVisitors: number;
}

export interface ApiFrequencyBucket {
  bucketStart: string;
  requests: number;
  failures?: {
    estimatedRoutes: number;
    hotspots: { endpoint: string; estimatedRequests: number }[];
  };
}

export interface ApiHotEndpoint {
  method: string;
  path: string;
  requests: number;
  p50Ms: number | null;
  p95Ms: number | null;
  p99Ms: number | null;
}

export interface MonitorHistoryResp {
  visitorHistory: MonitorHistoryPoint[];
  from: string;
  to: string;
}

export interface ProviderLink {
  providerId: string;
  displayName: string;
}

export interface ProviderSettings extends ProviderLink {
  enabled: boolean;
  configurationUrl: string;
  clientId: string;
  scopes: string[];
  otherAudiences: string[];
  dynamicRedirect: boolean;
  redirectUri: string;
  revision?: string;
}

export interface OidcProvider extends ProviderSettings {
  secretConfigured: boolean;
  revision: string;
}

export interface ProviderEnrollment {
  usernameRequired: true;
  expiresIn: number;
}

export type ProviderLogin = { providerId: string; state: string } & ({ code: string } | { username: string });

export interface OidcClient {
  clientId: string;
  redirectUris: string[];
  postLogoutRedirectUris?: string[];
  /** Returned by the server on create or secret rotation; absent on list/read queries. */
  clientSecret?: string;
}

export interface OidcClientReq extends OidcClient {
  clientSecret?: string;
}

export interface OidcClientPage {
  issuer: string;
  devMode: boolean;
  clients: OidcClient[];
  nextPageToken: string | null;
}

export type TaskStatus = 'todo' | 'in_progress' | 'done';

export interface TaskInput {
  title: string;
  description: string;
}

export interface Task extends TaskInput {
  id: string;
  user_id: string;
  status: TaskStatus;
  created_at: string;
  updated_at: string;
}

export interface TranslationInput {
  source: string;
  destination: string;
  original: string;
}

export interface Translation extends TranslationInput {
  translation: string;
}
