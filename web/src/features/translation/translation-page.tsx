import { translate as tr, useTranslation, type Message } from '../../i18n';
import { useState } from 'react';
import { Alert, Box, Button, Divider, IconButton, LinearProgress, MenuItem, Pagination,
  Stack, TextField, Tooltip, Typography } from '@mui/material';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded';
import TranslateRounded from '@mui/icons-material/TranslateRounded';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../auth/auth-context';
import { EmptyState } from '../../components/empty-state';
import { useFeedback } from '../../components/feedback';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { getTranslationHistory, translate } from '../../lib/api';
import type { Translation } from '../../lib/api-types';
import { describeApiError } from '../../lib/error-messages';
import { can, PERMISSIONS } from '../../lib/permissions';

const languages: Record<string, Message> = {
  'zh-cn': '简体中文', 'zh-tw': '繁體中文', en: '英语', ja: '日语', ko: '韩语', fr: '法语',
  de: '德语', es: '西班牙语', ru: '俄语', it: '意大利语', pt: '葡萄牙语', ar: '阿拉伯语',
  hi: '印地语', id: '印度尼西亚语', th: '泰语', vi: '越南语',
};
const language = (code: string) => code === 'auto' ? tr('自动检测') : languages[code.toLowerCase()] ? tr(languages[code.toLowerCase()]) : code;
const limit = 10;
const maxLength = 255;
const textStyle = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' };

export default function TranslationPage() {
  const t = useTranslation();
  const { user } = useAuth();
  const notify = useFeedback();
  const client = useQueryClient();
  const allowed = can(user, PERMISSIONS.translate);
  const showHistory = can(user, PERMISSIONS.translationHistory);
  const [original, setOriginal] = useState('');
  const [source, setSource] = useState('auto');
  const [destination, setDestination] = useState('en');
  const [page, setPage] = useState(1);
  const history = useQuery({
    queryKey: ['translation', user?.id, user?.currentOrganization?.id, page],
    queryFn: () => getTranslationHistory(limit, (page - 1) * limit),
    enabled: showHistory,
  });
  const submit = useMutation({
    mutationFn: translate,
    onSuccess: () => {
      setPage(1);
      return client.invalidateQueries({ queryKey: ['translation', user?.id] });
    },
  });
  const result = submit.data?.translation ?? '';

  function reuse(row: Translation) {
    setOriginal(row.original);
    setSource(row.source.toLowerCase());
    setDestination(row.destination.toLowerCase());
    submit.reset();
    document.getElementById('translation-source')?.focus();
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      notify(t('译文已复制'));
    } catch {
      notify(t('无法访问剪贴板，请手动复制。'));
    }
  }

  function picker(isSource: boolean) {
    const value = isSource ? source : destination;
    return (
      <TextField select label={isSource ? t('原文语言') : t('目标语言')} value={value} size='small'
        sx={{ flex: 1, minWidth: 0 }} disabled={submit.isPending}
        onChange={(e) => {
          (isSource ? setSource : setDestination)(e.target.value);
          submit.reset();
        }}>
        {isSource && <MenuItem value='auto'>{t('自动检测')}</MenuItem>}
        {value !== 'auto' && !languages[value] && <MenuItem value={value}>{value}</MenuItem>}
        {Object.entries(languages).map(([key, name]) => <MenuItem key={key} value={key}>{t(name)}</MenuItem>)}
      </TextField>
    );
  }

  return (
    <>
      <PageHeader title={t('文本翻译')} description={allowed ? t('通过 Google 翻译处理原文。请勿输入敏感信息。') : t('查看个人翻译历史。')} />
      <Stack sx={{ gap: 3 }}>
        {allowed && <SectionCard>
          <Stack sx={{ gap: 2.5 }}>
            <Stack direction='row' sx={{ alignItems: 'center', gap: { xs: 0.5, sm: 2 } }}>
              {picker(true)}
              <Tooltip title={t('交换语言')}>
                <span><IconButton aria-label={t('交换语言')} disabled={source === 'auto' || submit.isPending}
                  onClick={() => {
                    setSource(destination);
                    setDestination(source);
                    if (result) setOriginal(result);
                    submit.reset();
                  }}><SwapHorizRounded /></IconButton></span>
              </Tooltip>
              {picker(false)}
            </Stack>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
              <TextField id='translation-source' label={t('原文')} multiline rows={6} placeholder={t('输入需要翻译的文本')}
                disabled={submit.isPending} value={original} onChange={(e) => { setOriginal(e.target.value); submit.reset(); }}
                slotProps={{ htmlInput: { maxLength } }} helperText={`${original.length} / ${maxLength}`} />
              <Box sx={{ position: 'relative' }}>
                <TextField fullWidth label={t('译文')} multiline rows={6} value={result}
                  slotProps={{ input: { readOnly: true }, inputLabel: { shrink: true } }}
                  placeholder={submit.isPending ? t('正在翻译…') : t('翻译结果将在这里显示')} />
                {result && <Button size='small' startIcon={<ContentCopyRounded />} onClick={() => copy(result)}>{t('复制译文')}</Button>}
              </Box>
            </Box>
            {source === destination && <Alert severity='info'>{t('请选择不同的原文和目标语言。')}</Alert>}
            {submit.isError && <Alert severity='error'>{describeApiError(submit.error, { path: '/translation/do-translate', fallback: t('翻译失败，请稍后重试。') })}</Alert>}
            <Stack direction='row' sx={{ justifyContent: 'flex-end', gap: 1 }}>
              <Button disabled={!original || submit.isPending} onClick={() => { setOriginal(''); submit.reset(); }}>{t('清空')}</Button>
              <Button variant='contained' loading={submit.isPending} startIcon={<TranslateRounded />}
                disabled={!original.trim() || source === destination || original.length > maxLength}
                onClick={() => submit.mutate({ source, destination, original })}>{t('翻译')}</Button>
            </Stack>
          </Stack>
        </SectionCard>}
        {showHistory && <SectionCard title={t('翻译历史')} description={t('共 {count} 条，最近的记录排在前面', { count: history.data?.total ?? 0 })}>
          {history.isFetching && <LinearProgress />}
          {history.isError && <Alert severity='error'>{describeApiError(history.error, t('翻译历史加载失败。'))}</Alert>}
          {history.isSuccess && !history.data.history?.length && <EmptyState title={t('暂无翻译记录')} description={t('翻译成功后，记录会显示在这里。')} />}
          <Stack divider={<Divider />}>
            {history.data?.history?.map((row, index) => (
              <Stack key={index} sx={{ gap: 1, py: 2 }}>
                <Stack direction='row' sx={{ alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                  <Typography variant='caption' color='text.secondary' sx={{ mr: 'auto' }}>
                    {language(row.source)} → {language(row.destination)}
                  </Typography>
                  {allowed && <Button size='small' disabled={submit.isPending} onClick={() => reuse(row)}>{t('复用原文')}</Button>}
                  <Button size='small' onClick={() => copy(row.translation)}>{t('复制译文')}</Button>
                </Stack>
                <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
                  <Typography sx={textStyle} color='text.secondary'>{row.original}</Typography>
                  <Typography sx={textStyle}>{row.translation}</Typography>
                </Box>
              </Stack>
            ))}
          </Stack>
          {(history.data?.total ?? 0) > limit && <Pagination page={page} sx={{ mt: 2 }}
            count={Math.ceil((history.data?.total ?? 0) / limit)} onChange={(_, value) => setPage(value)} />}
        </SectionCard>}
      </Stack>
    </>
  );
}
