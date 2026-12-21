import { useTranslation, type Message } from '../../i18n';
import {
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { StatusChip } from '../../components/status-chip';
import type { StatusTone } from '../../components/status-chip';

interface Endpoint {
  method: string;
  path: string;
  description: Message;
  auth: Message;
  status: '已接入';
  tone: StatusTone;
}

const endpoints: Endpoint[] = [
  { method: 'POST', path: '/v1/auth/login', description: '用户名密码登录，返回 access_token', auth: '公开', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/v1/auth/register', description: '创建新账号，默认没有角色', auth: '公开', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/v1/auth/refresh', description: '轮转 refresh_token 并换发 access_token', auth: 'HttpOnly Cookie', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/v1/auth/logout', description: '退出登录并撤销会话', auth: '会话', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/v1/me/avatar/presign', description: '申请头像上传凭证', auth: 'Bearer', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/v1/me/avatar/confirm', description: '确认头像', auth: 'Bearer', status: '已接入', tone: 'success' },
  { method: 'DELETE', path: '/v1/me/avatar', description: '移除头像', auth: 'Bearer', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/v1/organization/{id}/logo', description: '申请组织 Logo 上传凭证', auth: 'RBAC', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/v1/organization/{id}/logo/confirm', description: '确认组织 Logo', auth: 'RBAC', status: '已接入', tone: 'success' },
  { method: 'DELETE', path: '/v1/organization/{id}/logo', description: '移除组织 Logo', auth: 'RBAC', status: '已接入', tone: 'success' },
  { method: 'PUT', path: 'uploadUrl', description: '向 RustFS 直传 JPEG 图片', auth: 'S3 预签名', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/v1/me', description: '读取当前账号资料', auth: 'Bearer（所有登录用户）', status: '已接入', tone: 'success' },
  { method: 'PUT', path: '/v1/me', description: '更新昵称、邮箱与简介', auth: 'Bearer（所有登录用户）', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/v1/me', description: '校验当前密码并修改密码', auth: 'Bearer（所有登录用户）', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/v1/user', description: '分页查询系统用户', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/v1/user/{id}', description: '根据 ID 查询系统用户', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/v1/user', description: '创建系统用户', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'PUT', path: '/v1/user/{id}', description: '修改系统用户', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'DELETE', path: '/v1/user', description: '批量删除系统用户', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/v1/role', description: '分页查询系统角色', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/v1/role/{id}', description: '根据 ID 查询系统角色', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/v1/role', description: '创建系统角色（仅可绑定自己的权限）', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'PUT', path: '/v1/role/{id}', description: '修改系统角色', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'DELETE', path: '/v1/role', description: '批量删除已解除用户与权限绑定的角色', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/v1/role/permission-options', description: '查询角色可绑定的权限', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/v1/permission', description: '查询服务端生成的 API 权限列表', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/v1/permission/{id}', description: '根据 ID 查询 API 权限', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/v1/auth/username-available', description: '检查用户名是否可用', auth: '公开', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/v1/me/organization', description: '切换当前组织', auth: 'Bearer', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/v1/organization', description: '查询组织列表', auth: 'RBAC', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/v1/organization/tree', description: '查看组织树', auth: 'RBAC', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/v1/organization', description: '创建组织', auth: 'RBAC', status: '已接入', tone: 'success' },
  { method: 'PUT', path: '/v1/organization/{id}', description: '修改组织', auth: 'RBAC', status: '已接入', tone: 'success' },
  { method: 'PATCH', path: '/v1/organization/{id}/status', description: '启用或停用组织', auth: 'RBAC', status: '已接入', tone: 'success' },
  { method: 'DELETE', path: '/v1/organization', description: '删除组织', auth: '全局权限', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/v1/login-log', description: '查询登录和刷新记录', auth: '全局权限', status: '已接入', tone: 'success' },
  { method: 'DELETE', path: '/v1/login-log', description: '删除登录记录', auth: '全局权限', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/v1/monitor/overview', description: '查看 Go 与 Redis 运行指标', auth: '全局权限', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/v1/monitor/history', description: '查看登录与刷新趋势', auth: '全局权限', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/v1/monitor/api-frequency', description: '查看最近六小时的请求量', auth: '全局权限', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/v1/monitor/api-frequency/hotspots', description: '查看热点接口和耗时分位数', auth: '全局权限', status: '已接入', tone: 'success' },
];

export default function ApiStatusPage() {
  const t = useTranslation();
  return (
    <>
      <PageHeader eyebrow={t('系统')} title={t('API 状态')} />

      <SectionCard title={t('接口清单')} description={t('“已接入”表示控制台会直接调用。')} noPadding>
        <TableContainer sx={{ overflowX: 'auto' }}>
          <Table sx={{ minWidth: 760 }} aria-label={t('后端接口清单')}>
            <TableHead>
              <TableRow>
                <TableCell>{t('方法')}</TableCell>
                <TableCell>{t('路径')}</TableCell>
                <TableCell>{t('说明')}</TableCell>
                <TableCell>{t('认证')}</TableCell>
                <TableCell>{t('状态')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {endpoints.map((endpoint) => (
                <TableRow key={`${endpoint.method}-${endpoint.path}`} hover>
                  <TableCell>
                    <Chip
                      label={endpoint.method}
                      variant='outlined'
                      sx={{ fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 10 }}
                    />
                  </TableCell>
                  <TableCell sx={{ fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 12 }}>
                    {endpoint.path}
                  </TableCell>
                  <TableCell>{t(endpoint.description)}</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>{t(endpoint.auth)}</TableCell>
                  <TableCell>
                    <StatusChip label={t(endpoint.status)} tone={endpoint.tone} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </SectionCard>
    </>
  );
}
