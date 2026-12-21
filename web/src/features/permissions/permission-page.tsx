import { useTranslation } from '../../i18n';
import { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Chip,
  CircularProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { SearchField } from '../../components/search-field';
import { EmptyState } from '../../components/empty-state';
import { ActionButton } from '../../components/action-button';
import { describeApiError } from '../../lib/error-messages';
import { usePermissions } from './permissions-query';

const scopeLabels = {
  ROLE: '按角色授权',
  PRIVILEGED: '仅全局域特权用户',
} as const;

export default function PermissionPage() {
  const t = useTranslation();
  const [keyword, setKeyword] = useState('');
  const permissions = usePermissions();

  const filtered = useMemo(() => {
    const needle = keyword.trim().toLowerCase();
    return (permissions.data ?? []).filter((permission) => {
      if (!needle) return true;
      return [
        permission.name,
        permission.code,
        permission.scopeType,
        ...permission.endpoints.flatMap((endpoint) => [endpoint.path, endpoint.action]),
      ].some((value) => (value ?? '').toLowerCase().includes(needle));
    });
  }, [keyword, permissions.data]);

  return (
    <>
      <PageHeader
        eyebrow={t('访问控制')}
        title={t('权限列表')}
        description={t('权限作用域由服务端定义。角色授权在角色管理中维护。')}
        action={
          <ActionButton variant='outlined' icon={<RefreshRounded />} refresh onClick={() => permissions.refetch()}>
            {t('刷新权限')}
          </ActionButton>
        }
      />

      <SectionCard noPadding>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          sx={{
            alignItems: { xs: 'stretch', sm: 'center' },
            justifyContent: 'space-between',
            gap: 2,
            p: 2.5,
          }}
        >
          <SearchField
            placeholder={t('搜索名称、编码或端点')}
            value={keyword}
            onChange={setKeyword}
          />
          <Typography variant='body2' sx={{ color: 'text.secondary' }}>
            {filtered.length} / {permissions.data?.length ?? 0} {t('个权限 · 由服务端初始化生成')}
          </Typography>
        </Stack>

        {permissions.isError && (
          <Box sx={{ px: 2.5, pb: 2.5 }}>
            <Alert
              severity='error'
              action={
                <ActionButton
                  color='inherit'
                  size='small'
                  icon={<RefreshRounded sx={{ fontSize: 16 }} />}
                  refresh
                  onClick={() => permissions.refetch()}
                >
                  {t('重试')}
                </ActionButton>
              }
            >
              {describeApiError(permissions.error, t('权限列表加载失败。'))}
            </Alert>
          </Box>
        )}

        {permissions.isPending ? (
          <Stack sx={{ alignItems: 'center', gap: 1.5, py: 8 }}>
            <CircularProgress size={26} />
            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
              {t('正在加载权限清单…')}
            </Typography>
          </Stack>
        ) : filtered.length === 0 ? (
          <EmptyState
            title={permissions.data?.length ? t('没有匹配的权限') : t('暂无权限')}
            description={
              permissions.data?.length
                ? t('尝试调整搜索关键词或筛选条件。')
                : t('服务端尚未生成任何 API 权限，请检查控制器注解。')
            }
          />
        ) : (
          <TableContainer sx={{ overflowX: 'auto' }}>
            <Table sx={{ minWidth: 640 }} aria-label={t('API 权限列表')}>
              <TableHead>
                <TableRow>
                  <TableCell>{t('权限')}</TableCell>
                  <TableCell>{t('作用域')}</TableCell>
                  <TableCell>{t('端点')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map((permission) => (
                    <TableRow hover key={permission.id}>
                      <TableCell>
                        <Typography variant='body2' sx={{ fontWeight: 600 }}>
                          {permission.name}
                        </Typography>
                        <Typography
                          variant='caption'
                          sx={{ color: 'text.secondary', fontFamily: 'ui-monospace, Consolas, monospace' }}
                        >
                          {permission.code}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>
                        <Chip size='small' variant='outlined' label={t(scopeLabels[permission.scopeType])} />
                      </TableCell>
                      <TableCell sx={{ maxWidth: 340 }}>
                        <Stack sx={{ gap: 0.7 }}>
                          {permission.endpoints.map((endpoint) => (
                            <Stack
                              key={`${endpoint.action} ${endpoint.path}`}
                              direction='row'
                              sx={{ alignItems: 'center', gap: 1, minWidth: 0 }}
                            >
                              <Chip
                                label={endpoint.action.replace('HTTP_', '')}
                                variant='outlined'
                                sx={{
                                  fontFamily: 'ui-monospace, Consolas, monospace',
                                  fontSize: 10,
                                  height: 20,
                                  flexShrink: 0,
                                }}
                              />
                              <Typography
                                variant='caption'
                                sx={{
                                  fontFamily: 'ui-monospace, Consolas, monospace',
                                  wordBreak: 'break-all',
                                }}
                              >
                                {endpoint.path}
                              </Typography>
                            </Stack>
                          ))}
                        </Stack>
                      </TableCell>
                    </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </SectionCard>
    </>
  );
}
