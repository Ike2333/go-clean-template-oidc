import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, Button, LinearProgress, Link, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Tooltip, Typography,
} from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { useAuth } from '../../auth/auth-context';
import { ActionButton } from '../../components/action-button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { EmptyState } from '../../components/empty-state';
import { useFeedback } from '../../components/feedback';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { deleteOidcClient, listOidcClients } from '../../lib/api';
import type { OidcClient } from '../../lib/api-types';
import { describeApiError } from '../../lib/error-messages';
import { can, PERMISSIONS } from '../../lib/permissions';
import { ClientDialog } from './client-dialog';
import { copyToClipboard, maskClientSecret } from './secret-utils';

const clientKey = ['oidc-clients'] as const;

function Callbacks({ urls }: { urls: string[] }) {
  return urls.length ? urls.map((url) => (
    <Typography key={url} variant='body2' sx={{ overflowWrap: 'anywhere' }}>{url}</Typography>
  )) : '—';
}

function MaskedSecretButton({
  clientId,
  secret,
  copied,
  onCopy,
}: {
  clientId: string;
  secret: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <Tooltip title='点击复制完整 Client Secret'>
      <Button
        type='button'
        size='small'
        variant='outlined'
        color={copied ? 'success' : 'inherit'}
        aria-label={`复制 ${clientId} 的 Client Secret`}
        onClick={onCopy}
        endIcon={copied ? <CheckRounded fontSize='small' /> : <ContentCopyRounded fontSize='small' />}
        sx={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: '.78rem' }}
      >
        {maskClientSecret(secret)}
      </Button>
    </Tooltip>
  );
}

export default function ClientPage() {
  const { user } = useAuth();
  const notify = useFeedback();
  const cache = useQueryClient();
  const [editing, setEditing] = useState<OidcClient | 'new' | null>(null);
  const [deleting, setDeleting] = useState<OidcClient | null>(null);
  const [tokens, setTokens] = useState<string[]>([]);
  const [savedSecrets, setSavedSecrets] = useState<Record<string, string>>({});
  const [latestSaved, setLatestSaved] = useState<{ clientId: string; secret: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimer = useRef<number | null>(null);
  const token = tokens.at(-1);
  const query = useQuery({
    queryKey: [...clientKey, token],
    queryFn: () => listOidcClients(token),
  });
  const { data } = query;
  const next = data?.nextPageToken;
  const modify = can(user, PERMISSIONS.oidcClientModify);
  const remove = can(user, PERMISSIONS.oidcClientRemove);

  useEffect(() => () => {
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
  }, []);

  function refreshList() {
    setTokens([]);
    void cache.invalidateQueries({ queryKey: clientKey });
  }

  async function handleCopySecret(key: string, secret: string) {
    const ok = await copyToClipboard(secret);
    if (!ok) {
      notify('复制失败，请检查浏览器剪贴板权限。');
      return;
    }
    setCopiedKey(key);
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopiedKey(null), 2000);
    notify('已复制 Client Secret 到剪贴板。');
  }

  const deletion = useMutation({
    mutationFn: deleteOidcClient,
    onSuccess: (_, deletedId) => {
      notify('已删除接入方。');
      setSavedSecrets((prev) => {
        if (!(deletedId in prev)) return prev;
        const nextSecrets = { ...prev };
        delete nextSecrets[deletedId];
        return nextSecrets;
      });
      setLatestSaved((prev) => (prev?.clientId === deletedId ? null : prev));
      setDeleting(null);
      refreshList();
    },
    onError: (err) => notify(describeApiError(err, '删除接入方失败。')),
  });

  return (
    <>
      <PageHeader eyebrow='Access Control' title='OIDC 接入方'
        description='允许第三方应用通过授权码流程使用平台账号登录。'
        action={<>
          <ActionButton icon={<RefreshRounded />} variant='outlined' refresh onClick={() => query.refetch()}>刷新</ActionButton>
          {can(user, PERMISSIONS.oidcClientAdd) && (
            <Button startIcon={<AddRounded />} variant='contained' onClick={() => setEditing('new')}>新增接入方</Button>
          )}
        </>} />
      <Stack sx={{ gap: 2.5 }}>
        {query.isError && <Alert severity='error'>{describeApiError(query.error, '无法加载接入方。')}</Alert>}
        {query.isLoading && <LinearProgress />}
        {latestSaved && (
          <Alert severity='success' onClose={() => setLatestSaved(null)}>
            <Stack direction='row' sx={{ gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant='body2'>
                已保存接入方 <strong>{latestSaved.clientId}</strong>，点击脱敏密钥即可复制完整 Client Secret（刷新页面后将不再保留明文）：
              </Typography>
              <MaskedSecretButton
                clientId={latestSaved.clientId}
                secret={latestSaved.secret}
                copied={copiedKey === `banner:${latestSaved.clientId}`}
                onCopy={() => void handleCopySecret(`banner:${latestSaved.clientId}`, latestSaved.secret)}
              />
            </Stack>
          </Alert>
        )}
        {data && <>
          <SectionCard>
            <Stack direction='row' sx={{ gap: 1.5, alignItems: 'baseline', flexWrap: 'wrap' }}>
              <Typography color='text.secondary' variant='body2'>Issuer</Typography>
              <Typography component='code' sx={{ overflowWrap: 'anywhere' }}>{data.issuer}</Typography>
              <Link href={data.issuer.replace(/\/$/, '') + '/.well-known/openid-configuration'}
                target='_blank' rel='noreferrer'>查看发现文档</Link>
            </Stack>
          </SectionCard>
          <SectionCard noPadding>
            {data.clients.length === 0
              ? <EmptyState title='暂无接入方' description='登记第三方应用的 Client ID、密钥和登录回调地址后即可接入。' />
              : <TableContainer>
                  <Table sx={{ minWidth: 640 }}>
                    <TableHead>
                      <TableRow>
                        <TableCell>Client ID</TableCell>
                        <TableCell>Client Secret</TableCell>
                        <TableCell>登录回调</TableCell>
                        <TableCell>退出回调</TableCell>
                        {(modify || remove) && <TableCell align='right'>操作</TableCell>}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {data.clients.map((row) => {
                        const fullSecret = savedSecrets[row.clientId] ?? row.clientSecret;
                        return (
                          <TableRow key={row.clientId} hover>
                            <TableCell sx={{ maxWidth: 220, overflowWrap: 'anywhere', fontWeight: 600 }}>
                              {row.clientId}
                            </TableCell>
                            <TableCell sx={{ whiteSpace: 'nowrap' }}>
                              {fullSecret ? (
                                <MaskedSecretButton
                                  clientId={row.clientId}
                                  secret={fullSecret}
                                  copied={copiedKey === `row:${row.clientId}`}
                                  onCopy={() => void handleCopySecret(`row:${row.clientId}`, fullSecret)}
                                />
                              ) : (
                                <Typography variant='body2' color='text.secondary'>
                                  ••••••••（仅新增或重置后可复制）
                                </Typography>
                              )}
                            </TableCell>
                            <TableCell sx={{ maxWidth: 330 }}><Callbacks urls={row.redirectUris} /></TableCell>
                            <TableCell sx={{ maxWidth: 330 }}><Callbacks urls={row.postLogoutRedirectUris ?? []} /></TableCell>
                            {(modify || remove) && <TableCell align='right' sx={{ whiteSpace: 'nowrap' }}>
                              {modify && <Button size='small' onClick={() => setEditing(row)}>编辑</Button>}
                              {remove && <Button size='small' color='error' onClick={() => setDeleting(row)}>删除</Button>}
                            </TableCell>}
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>}
          </SectionCard>
        </>}
        {(token || next) && <Stack direction='row' sx={{ justifyContent: 'flex-end', gap: 1 }}>
          <Button disabled={!token} onClick={() => setTokens(tokens.slice(0, -1))}>上一页</Button>
          <Button disabled={!next} onClick={() => next && setTokens([...tokens, next])}>下一页</Button>
        </Stack>}
      </Stack>
      {editing && <ClientDialog client={editing} onClose={() => setEditing(null)} onSaved={(saved) => {
        if (saved.clientSecret) {
          setSavedSecrets((prev) => ({ ...prev, [saved.clientId]: saved.clientSecret! }));
          setLatestSaved({ clientId: saved.clientId, secret: saved.clientSecret });
          notify(editing === 'new'
            ? '已新增接入方，点击脱敏密钥即可复制完整 Client Secret。'
            : '已更新接入方密钥，点击脱敏密钥即可复制完整 Client Secret。');
        } else {
          notify('已保存接入方。');
        }
        setEditing(null);
        refreshList();
      }} />}
      <ConfirmDialog open={!!deleting} title='删除接入方？' confirmLabel='删除' confirmColor='error'
        description={`删除后，「${deleting?.clientId}」将无法再使用平台账号发起登录。`}
        loading={deletion.isPending} onClose={() => setDeleting(null)}
        onConfirm={() => deleting && deletion.mutate(deleting.clientId)} />
    </>
  );
}
