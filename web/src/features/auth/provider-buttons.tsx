import { useTranslation } from '../../i18n';
import { useEffect, useState } from 'react';
import { Alert, Button, Divider, Stack } from '@mui/material';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import { providerLinks, startProviderLogin } from '../../lib/api';
import type { ProviderLink } from '../../lib/api-types';

export function ProviderButtons({ from }: { from: string }) {
  const t = useTranslation();
  const [links, setLinks] = useState<ProviderLink[]>([]);
  const [pending, setPending] = useState<string>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let request: AbortController | undefined;
    function refresh() {
      request?.abort();
      request = new AbortController();
      const { signal } = request;
      void providerLinks(signal).then((rows) => {
        if (!signal.aborted) setLinks(rows);
      }).catch(() => {
        if (!signal.aborted) setLinks([]);
      });
    }
    function resume() {
      setPending(undefined);
      refresh();
    }
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', resume);
    return () => {
      request?.abort();
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', resume);
    };
  }, []);

  async function start(id: string) {
    setPending(id);
    setFailed(false);
    try {
      const { url, state } = await startProviderLogin(id);
      sessionStorage.setItem(`oidc.return.${state}`, from);
      window.location.assign(url);
    } catch {
      setFailed(true);
      setPending(undefined);
    }
  }

  if (!links.length) return null;
  return (
    <Stack sx={{ mt: 3, gap: 1.5 }}>
      <Divider sx={{ color: 'text.secondary', fontSize: 13 }}>{t('其他登录方式')}</Divider>
      {failed && <Alert severity='error'>{t('无法连接身份提供方，请稍后重试。')}</Alert>}
      {links.map(({ providerId, displayName }) => (
        <Button key={providerId} variant='outlined' size='large' endIcon={<OpenInNewRounded />}
          disabled={Boolean(pending)} loading={pending === providerId} onClick={() => start(providerId)}>
          {t('使用 {displayName} 登录', { displayName })}
        </Button>
      ))}
    </Stack>
  );
}
