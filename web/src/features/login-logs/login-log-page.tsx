import { translate as tr, useTranslation, type Message } from '../../i18n';
import { useMemo, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import HistoryRounded from '@mui/icons-material/HistoryRounded';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { SearchField } from '../../components/search-field';
import { EmptyState } from '../../components/empty-state';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { ActionButton } from '../../components/action-button';
import { useFeedback } from '../../components/feedback';
import { useDebouncedValue } from '../../hooks/use-debounced-value';
import { useAuth } from '../../auth/auth-context';
import { deleteLoginLogs, listLoginLogs } from '../../lib/api';
import { describeApiError } from '../../lib/error-messages';
import type { LoginLogResp, LoginMethod } from '../../lib/api-types';
import { formatDateTime } from '../../lib/format';
import { can, PERMISSIONS } from '../../lib/permissions';

type MethodFilter = 'ALL' | LoginMethod;

const FILTERS: { value: MethodFilter; label: Message }[] = [
  { value: 'ALL', label: '全部方式' },
  { value: 'LOGIN', label: '密码登录' },
  { value: 'OIDC', label: 'OIDC 登录' },
  { value: 'REFRESH_TOKEN', label: '令牌刷新' },
];

function methodLabel(method: LoginMethod) {
  const filter = FILTERS.find((item) => item.value === method);
  return filter ? tr(filter.label) : method;
}

export default function LoginLogPage() {
  const t = useTranslation();
  const notify = useFeedback();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const canRemove = can(user, PERMISSIONS.loginLogRemove);

  const [keyword, setKeyword] = useState('');
  const [method, setMethod] = useState<MethodFilter>('ALL');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [selected, setSelected] = useState<number[]>([]);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const debouncedKeyword = useDebouncedValue(keyword);

  const query = useQuery({
    queryKey: ['login-logs', debouncedKeyword, method, page, pageSize],
    queryFn: () =>
      listLoginLogs({
        keyword: debouncedKeyword.trim() || undefined,
        method: method === 'ALL' ? undefined : method,
        page,
        size: pageSize,
      }),
    placeholderData: keepPreviousData,
  });

  const rows = query.data?.content ?? [];
  const total = query.data?.page.totalElements ?? 0;
  const pageIds = useMemo(() => (query.data?.content ?? []).map((row) => row.id), [query.data]);
  const allSelected = pageIds.length > 0 && pageIds.every((id) => selected.includes(id));

  const remove = useMutation({
    mutationFn: (ids: number[]) => deleteLoginLogs(ids),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['login-logs'] });
      notify(t('已删除 {count} 条登录日志。', { count: selected.length }));
      setSelected([]);
      setDeleteOpen(false);
    },
    onError: (error: unknown) => {
      notify(describeApiError(error, t('登录日志删除失败，请稍后重试。')));
    },
  });

  const toggleAll = () => {
    setSelected((current) => {
      if (allSelected) return current.filter((id) => !pageIds.includes(id));
      return [...new Set([...current, ...pageIds])];
    });
  };

  const toggleOne = (id: number) => {
    setSelected((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    );
  };

  return (
    <>
      <PageHeader
        eyebrow={t('审计追踪')}
        title={t('登录日志')}
        description={t('记录用户通过密码登录或 refresh_token 换发 access_token 进入系统的时间、IP 与客户端。日志采用缓冲批量写入，极端情况下可能延迟或少量缺失。')}
        action={
          <ActionButton
            variant='outlined'
            icon={<RefreshRounded />}
            refresh
            onClick={() => query.refetch()}
          >
            {t('刷新')}
          </ActionButton>
        }
      />

      <SectionCard noPadding>
        <Tabs
          value={method}
          onChange={(_, value: MethodFilter) => {
            setMethod(value);
            setPage(0);
            setSelected([]);
          }}
          variant='scrollable'
          aria-label={t('登录方式筛选')}
          sx={{ px: 1, borderBottom: '1px solid', borderColor: 'divider' }}
        >
          {FILTERS.map((filter) => (
            <Tab key={filter.value} value={filter.value} label={t(filter.label)} />
          ))}
        </Tabs>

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
            placeholder={t('搜索用户名')}
            value={keyword}
            onChange={(value) => {
              setKeyword(value);
              setPage(0);
            }}
          />
          <Stack direction='row' sx={{ alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
              {t('{total} 条记录', { total })}
              {selected.length > 0 ? t(' · 已选 {count} 条', { count: selected.length }) : ''}
            </Typography>
            {canRemove && (
              <Button
                color='error'
                variant='outlined'
                size='small'
                startIcon={<DeleteOutlineRounded />}
                disabled={selected.length === 0}
                onClick={() => setDeleteOpen(true)}
              >
                {t('删除所选')}
              </Button>
            )}
          </Stack>
        </Stack>

        {query.isError && (
          <Box sx={{ px: 2.5, pb: 2.5 }}>
            <Alert
              severity='error'
              action={
                <ActionButton
                  color='inherit'
                  size='small'
                  icon={<RefreshRounded sx={{ fontSize: 16 }} />}
                  refresh
                  onClick={() => query.refetch()}
                >
                  {t('重试')}
                </ActionButton>
              }
            >
              {describeApiError(query.error, t('登录日志加载失败。'))}
            </Alert>
          </Box>
        )}

        {query.isPending ? (
          <Stack sx={{ alignItems: 'center', gap: 1.5, py: 8 }}>
            <CircularProgress size={26} />
            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
              {t('正在加载登录日志…')}
            </Typography>
          </Stack>
        ) : rows.length === 0 ? (
          <EmptyState
            title={t('暂无登录日志')}
            description={t('用户成功登录或刷新令牌后，日志会先进入缓冲池，再批量写入数据库。')}
          />
        ) : (
          <>
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table sx={{ minWidth: 860 }} aria-label={t('登录日志列表')}>
                <TableHead>
                  <TableRow>
                    {canRemove && (
                      <TableCell padding='checkbox'>
                        <Checkbox
                          checked={allSelected}
                          indeterminate={pageIds.some((id) => selected.includes(id)) && !allSelected}
                          onChange={toggleAll}
                          slotProps={{ input: { 'aria-label': t('选择当前页全部日志') } }}
                        />
                      </TableCell>
                    )}
                    <TableCell>{t('用户')}</TableCell>
                    <TableCell>{t('登录方式')}</TableCell>
                    <TableCell>{t('登录时间')}</TableCell>
                    <TableCell>IP</TableCell>
                    <TableCell>User-Agent</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((log: LoginLogResp) => (
                    <TableRow hover key={log.id} selected={selected.includes(log.id)}>
                      {canRemove && (
                        <TableCell padding='checkbox'>
                          <Checkbox
                            checked={selected.includes(log.id)}
                            onChange={() => toggleOne(log.id)}
                            slotProps={{
                              input: { 'aria-label': t('选择 {username} 的登录日志', { username: log.username }) },
                            }}
                          />
                        </TableCell>
                      )}
                      <TableCell>
                        <Typography variant='body2' sx={{ fontWeight: 600 }}>
                          {log.username}
                        </Typography>
                        <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                          {t('用户 #{userId}', { userId: log.userId })}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={methodLabel(log.loginMethod)}
                          size='small'
                          color={log.loginMethod === 'LOGIN' ? 'primary' : 'info'}
                          variant='outlined'
                          sx={{ fontSize: 11 }}
                        />
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap', color: 'text.secondary', fontSize: 13 }}>
                        {formatDateTime(log.loginAt)}
                      </TableCell>
                      <TableCell
                        sx={{ fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 12 }}
                      >
                        {log.ip || '—'}
                      </TableCell>
                      <TableCell sx={{ maxWidth: 320 }}>
                        <Tooltip title={log.userAgent ?? ''} placement='top'>
                          <Typography
                            variant='caption'
                            sx={{
                              color: 'text.secondary',
                              display: 'block',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {log.userAgent || '—'}
                          </Typography>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            <TablePagination
              component='div'
              count={total}
              page={page}
              rowsPerPage={pageSize}
              rowsPerPageOptions={[10, 20, 50]}
              onPageChange={(_, nextPage) => setPage(nextPage)}
              onRowsPerPageChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(0);
              }}
              labelRowsPerPage={t('每页')}
              labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
            />
          </>
        )}
      </SectionCard>

      <ConfirmDialog
        open={deleteOpen}
        title={t('删除 {count} 条登录日志？', { count: selected.length })}
        description={t('删除后无法恢复。该操作只会移除审计日志，不影响用户账号或会话。')}
        confirmLabel={t('删除')}
        confirmColor='error'
        loading={remove.isPending}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => remove.mutate(selected)}
      />

      <Stack direction='row' sx={{ alignItems: 'center', gap: 1, mt: 2 }}>
        <HistoryRounded sx={{ fontSize: 16, color: 'text.disabled' }} />
        <Typography variant='caption' sx={{ color: 'text.secondary' }}>
          {t('每次成功刷新 access_token 也会生成一条「令牌刷新」记录。')}
        </Typography>
      </Stack>
    </>
  );
}
