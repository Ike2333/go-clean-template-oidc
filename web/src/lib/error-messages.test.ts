import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { describeApiError } from './error-messages';

describe('describeApiError', () => {
  it('maps POST /api/me 400 to a local password-mismatch message and never exposes detail', () => {
    const error = new ApiError(
      'submit failed',
      400,
      'password not matched: internal detail',
      '/api/me',
    );

    const message = describeApiError(error, {
      fallback: '密码修改失败，请稍后重试。',
      method: 'POST',
      path: '/api/me',
    });

    expect(message).toBe('密码不匹配，请重新输入当前密码。');
    expect(message).not.toContain('internal detail');
  });

  it('falls back to the known endpoint when the server returns about:blank', () => {
    const error = new ApiError('submit failed', 400, 'password not matched', 'about:blank');

    expect(describeApiError(error, { fallback: '保存失败', method: 'POST', path: '/api/me' })).toBe(
      '密码不匹配，请重新输入当前密码。',
    );
  });

  it('uses the method to distinguish profile validation from password mismatch', () => {
    const error = new ApiError('submit failed', 400, 'email is invalid', '/api/me');

    expect(
      describeApiError(error, { fallback: '保存失败', method: 'PUT', path: '/api/me' }),
    ).toBe('个人资料格式不正确，请检查后重试。');
  });

  it('maps a rejected login without rendering the server detail', () => {
    const error = new ApiError('unauthorized', 401, 'Bad credentials', '/api/auth/login');

    expect(describeApiError(error, { fallback: '登录失败', method: 'POST' })).toBe(
      '用户名或密码错误，请检查后重试。',
    );
  });


  it('maps registration conflicts and path ids', () => {
    expect(
      describeApiError(new ApiError('conflict', 409, 'duplicate', '/api/auth/register'), '注册失败'),
    ).toBe('用户名已被占用，请换一个用户名。');
    expect(
      describeApiError(new ApiError('not found', 404, 'user not found: 7', '/api/user/7'), '保存失败'),
    ).toBe('用户不存在或已被删除。');
    expect(
      describeApiError(new ApiError('not found', 404, 'user not found: 7', 'https://localhost:5173/api/user/7'), '保存失败'),
    ).toBe('用户不存在或已被删除。');
  });

  it('hides internal server details behind a generic message', () => {
    const error = new ApiError('server error', 500, 'SQLState: 23505', '/api/role');

    const message = describeApiError(error, '保存失败。');

    expect(message).toBe('服务暂时不可用，请稍后重试。');
    expect(message).not.toContain('SQLState');
  });

  it('keeps frontend-owned network messages for status 0', () => {
    const error = new ApiError('无法连接后端服务，请确认后端已经启动。');

    expect(describeApiError(error, '操作失败。')).toBe('无法连接后端服务，请确认后端已经启动。');
  });

  it('falls back for errors that are not ApiError', () => {
    expect(describeApiError(new Error('boom'), '操作失败。')).toBe('操作失败。');
  });
});
