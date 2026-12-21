import { translate as tr } from '../i18n';
import { ApiError } from './api';

export interface ApiErrorContext {
  /** Message shown when the status/type pair has no specific local mapping. */
  fallback: string;
  /** HTTP method of the failed request, uppercase or lowercase. Helps distinguish PUT /me from POST /me. */
  method?: string;
  /** Endpoint path used when the server omitted a problem type. */
  path?: string;
}

/**
 * Turns an API failure into a frontend-owned message.
 * <p>
 * The backend's `detail` is deliberately never returned here: it is useful in
 * devtools/logs, but it may contain implementation details and is not part of
 * the UI contract. The lookup is driven by the HTTP status plus the problem
 * `type` (the request path, or a stable `urn:jwt-bms:problem:*` identifier).
 */
export function describeApiError(error: unknown, context: string | ApiErrorContext): string {
  const options = typeof context === 'string' ? { fallback: context } : context;
  if (!(error instanceof ApiError)) return options.fallback;
  // Status 0 means the request never reached the server; its message is ours.
  if (error.status === 0) return error.message;

  const rawType = error.type && error.type !== 'about:blank' ? error.type : (options.path ?? '');
  const type = problemPath(rawType);
  const method = (options.method ?? '').toUpperCase();

  if (error.status === 400) {
    if (type === '/me') {
      return method === 'PUT'
        ? tr('个人资料格式不正确，请检查后重试。')
        : tr('密码不匹配，请重新输入当前密码。');
    }
    if (type === '/auth/login') return tr('用户名或密码格式不正确，请检查后重试。');
    if (type === '/auth/register') return tr('注册信息不合法，请检查后重试。');
    if (matches(type, '/user')) return tr('用户信息不合法，请检查后重试。');
    if (matches(type, '/role')) return tr('角色信息不合法，请检查后重试。');
    if (matches(type, '/organization')) return tr('组织信息不合法，请检查后重试。');
    if (matches(type, '/permission')) return tr('权限信息不合法，请检查后重试。');
    if (matches(type, '/login-log')) return tr('登录日志请求不合法，请检查后重试。');
    return tr('提交的信息不合法，请检查后重试。');
  }

  if (error.status === 401) {
    if (type === '/auth/login') return tr('用户名或密码错误，请检查后重试。');
    return tr('登录状态已失效，请重新登录。');
  }

  if (error.status === 403) {
    if (type === '/auth/login') return tr('当前账号已被禁用或不允许登录，请联系管理员。');
    if (matches(type, '/auth/register')) return tr('当前环境不允许注册账号。');
    return tr('当前账号没有访问该资源的权限。');
  }

  if (error.status === 404) {
    if (matches(type, '/user')) return tr('用户不存在或已被删除。');
    if (matches(type, '/role')) return tr('角色不存在或已被删除。');
    if (matches(type, '/organization')) return tr('组织不存在或已被删除。');
    if (matches(type, '/permission')) return tr('权限不存在或已被删除。');
    if (type === '/me') return tr('当前账号不存在或已被删除，请重新登录。');
    return tr('请求的资源不存在。');
  }

  if (error.status === 405) return tr('当前请求方式不被支持。');
  if (error.status === 409) {
    if (method === 'DELETE' && matches(type, '/user')) return tr('请先解除该用户的角色和组织成员关系。');
    if (method === 'DELETE' && matches(type, '/role')) return tr('请先解除用户对该角色的分配，并清空角色权限。');
    if (method === 'DELETE' && matches(type, '/organization')) return tr('请先清理子组织和角色后再删除组织。');
    if (method === 'PUT' && matches(type, '/user')) return tr('请检查账号信息，解除组织成员关系前需清空该组织角色。');
    if (type === '/auth/register') return tr('用户名已被占用，请换一个用户名。');
    if (matches(type, '/user')) return tr('用户名或邮箱已被占用，请更换后重试。');
    if (matches(type, '/role')) return tr('角色编码已存在，请更换后重试。');
    if (matches(type, '/organization')) return tr('组织编码已存在，请更换后重试。');
    return tr('数据冲突，请刷新后重试。');
  }
  if (error.status === 413) return tr('上传内容过大，请压缩后重试。');
  if (error.status === 422) return tr('提交的信息无法处理，请检查后重试。');
  if (error.status === 429) return tr('操作过于频繁，请稍后再试。');
  if (error.status >= 500 && type === '/translation/do-translate') return tr('翻译服务暂时不可用，原文已保留，请稍后重试。');
  if (error.status >= 500) return tr('服务暂时不可用，请稍后重试。');

  return options.fallback;
}

function problemPath(raw: string): string {
  if (!raw || raw === 'about:blank') return '';
  if (raw.startsWith('urn:')) return raw;
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    try {
      return normalizePath(new URL(raw).pathname);
    } catch {
      return normalizePath(raw);
    }
  }
  return normalizePath(raw);
}

function normalizePath(raw: string): string {
  const withoutQuery = raw.split('?')[0]?.split('#')[0] ?? '';
  const trimmed = withoutQuery === '/' ? '/' : withoutQuery.replace(/\/+$/, '');
  if (trimmed === '/v1') return '/';
  if (trimmed.startsWith('/v1/')) return trimmed.slice('/v1'.length);
  return trimmed;
}

function matches(type: string, base: string): boolean {
  return type === base || type.startsWith(`${base}/`);
}
