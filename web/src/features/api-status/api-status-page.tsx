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
  description: string;
  auth: string;
  status: '已接入';
  tone: StatusTone;
}

const endpoints: Endpoint[] = [
  { method: 'POST', path: '/api/auth/login', description: '用户名密码登录，返回 access_token', auth: '公开', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/api/auth/register', description: '创建新账号，默认没有角色', auth: '公开', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/api/auth/refresh', description: '轮转 refresh_token 并换发 access_token', auth: 'HttpOnly Cookie', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/api/auth/logout', description: '退出当前浏览器的 BMS 和单点登录会话', auth: 'Bearer + Cookie', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/api/me', description: '读取当前账号资料', auth: 'Bearer（所有登录用户）', status: '已接入', tone: 'success' },
  { method: 'PUT', path: '/api/me', description: '更新昵称、邮箱与简介', auth: 'Bearer（所有登录用户）', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/api/me', description: '校验当前密码并修改密码', auth: 'Bearer（所有登录用户）', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/api/me/avatar/presign', description: '获取头像直传地址', auth: 'Bearer（所有登录用户）', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/api/me/avatar/confirm', description: '确认上传并保存头像', auth: 'Bearer（所有登录用户）', status: '已接入', tone: 'success' },
  { method: 'DELETE', path: '/api/me/avatar', description: '移除当前头像', auth: 'Bearer（所有登录用户）', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/api/organization/{org_id}/logo', description: '获取组织 Logo 直传地址', auth: 'Bearer + 修改组织权限', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/api/organization/{org_id}/logo/confirm', description: '确认上传并保存组织 Logo', auth: 'Bearer + 修改组织权限', status: '已接入', tone: 'success' },
  { method: 'DELETE', path: '/api/organization/{org_id}/logo', description: '移除组织 Logo', auth: 'Bearer + 修改组织权限', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/api/user', description: '分页查询系统用户', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/api/user/{id}', description: '根据 ID 查询系统用户', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/api/user', description: '创建系统用户', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'PUT', path: '/api/user/{id}', description: '修改系统用户', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'DELETE', path: '/api/user', description: '批量删除系统用户', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/api/role', description: '分页查询系统角色', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/api/role/{id}', description: '根据 ID 查询系统角色', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'POST', path: '/api/role', description: '创建系统角色（仅可绑定自己的权限）', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'PUT', path: '/api/role/{id}', description: '修改系统角色', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'DELETE', path: '/api/role', description: '批量删除已解除用户与权限绑定的角色', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/api/role/permission-options', description: '查询角色可绑定的权限', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/api/permission', description: '查询服务端生成的 API 权限列表', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
  { method: 'GET', path: '/api/permission/{id}', description: '根据 ID 查询 API 权限', auth: 'Bearer + RBAC', status: '已接入', tone: 'success' },
];

export default function ApiStatusPage() {
  return (
    <>
      <PageHeader eyebrow='System' title='API 状态' />

      <SectionCard title='接口清单' description='“已接入”表示控制台会直接调用。' noPadding>
        <TableContainer sx={{ overflowX: 'auto' }}>
          <Table sx={{ minWidth: 760 }} aria-label='后端接口清单'>
            <TableHead>
              <TableRow>
                <TableCell>方法</TableCell>
                <TableCell>路径</TableCell>
                <TableCell>说明</TableCell>
                <TableCell>认证</TableCell>
                <TableCell>状态</TableCell>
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
                  <TableCell>{endpoint.description}</TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>{endpoint.auth}</TableCell>
                  <TableCell>
                    <StatusChip label={endpoint.status} tone={endpoint.tone} />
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
