import { useTranslation } from '../../i18n';
import { memo } from 'react';
import { alpha } from '@mui/material/styles';
import {
  Box,
  Button,
  ButtonBase,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import LightModeOutlined from '@mui/icons-material/LightModeOutlined';
import DarkModeOutlined from '@mui/icons-material/DarkModeOutlined';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import RestartAltRounded from '@mui/icons-material/RestartAltRounded';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { themePresets, presetTokens } from '../../theme/presets';
import type { Preferences } from '../../theme/preferences';
import type { ThemeId } from '../../theme/presets';
import { defaultPreferences, usePreferences } from '../../theme/preferences';

function previewColors(id: ThemeId, mode: Preferences['mode']) {
  const { accent, canvas, paper, text, border } = presetTokens(id, mode);
  return {
    '--bms-preview-accent': accent,
    '--bms-preview-canvas': canvas,
    '--bms-preview-paper': paper,
    '--bms-preview-text': text,
    '--bms-preview-border': border,
    '--bms-preview-accent-tint': alpha(accent, 0.1),
  };
}

const PresetPreview = memo(function PresetPreview({ id }: { id: ThemeId }) {
  return (
    <Box
      sx={[
        {
          ...previewColors(id, 'light'),
          bgcolor: 'var(--bms-preview-canvas)',
          p: 1.5,
          borderRadius: '8px',
          height: 120,
          display: 'flex',
          gap: 1,
          border: '1px solid var(--bms-preview-border)',
        },
        (theme) => theme.applyStyles('dark', previewColors(id, 'dark')),
      ]}
    >
      <Stack sx={{ gap: 0.8, width: 45, bgcolor: 'var(--bms-preview-paper)', p: 0.8, borderRadius: 0.5 }}>
        <Box sx={{ width: 12, height: 12, bgcolor: 'var(--bms-preview-accent)', borderRadius: 0.5, mb: 0.5 }} />
        {[0, 1, 2, 3].map((i) => (
          <Box
            key={i}
            sx={{ height: 4, bgcolor: i === 0 ? 'var(--bms-preview-accent)' : 'var(--bms-preview-border)', borderRadius: 1 }}
          />
        ))}
      </Stack>
      <Box sx={{ flex: 1 }}>
        <Box sx={{ bgcolor: 'var(--bms-preview-text)', width: '40%', height: 5, borderRadius: 1, mb: 1.5 }} />
        <Stack direction='row' sx={{ gap: 0.7 }}>
          {[0, 1, 2].map((i) => (
            <Box key={i} sx={{ bgcolor: 'var(--bms-preview-paper)', p: 0.8, flex: 1, borderRadius: 0.7 }}>
              <Box sx={{ height: 3, bgcolor: 'var(--bms-preview-border)', mb: 0.7 }} />
              <Box sx={{ height: 7, bgcolor: 'var(--bms-preview-accent)', width: '60%', borderRadius: 0.5 }} />
            </Box>
          ))}
        </Stack>
        <Box
          sx={{
            height: 31,
            bgcolor: 'var(--bms-preview-accent-tint)',
            mt: 1,
            borderBottom: '2px solid var(--bms-preview-accent)',
            borderRadius: 0.7,
          }}
        />
      </Box>
    </Box>
  );
});

export default function AppearancePage() {
  const t = useTranslation();
  const { preferences, updatePreferences } = usePreferences();

  return (
    <>
      <PageHeader
        eyebrow={t('外观设置')}
        title={t('让控制台更像你')}
        description={t('四套主题与明暗模式共享同一套语义色与组件默认值。偏好保存在当前浏览器中。')}
        action={
          <Button
            variant='outlined'
            startIcon={<RestartAltRounded />}
            onClick={() => updatePreferences(defaultPreferences)}
          >
            {t('恢复默认')}
          </Button>
        }
      />

      <Stack sx={{ gap: 2.5, maxWidth: 1100 }}>
        <SectionCard title={t('主题')} description={t('选择一套配色，所有页面会立即更新。')}>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' }, gap: 2, mt: 1 }}>
            {themePresets.map((preset) => {
              const active = preferences.themeId === preset.id;
              return (
                <ButtonBase
                  key={preset.id}
                  aria-label={t('{name} 主题', { name: preset.name })}
                  aria-pressed={active}
                  onClick={() => updatePreferences({ themeId: preset.id })}
                  sx={{
                    display: 'block',
                    textAlign: 'left',
                    border: '2px solid',
                    borderColor: active ? 'primary.main' : 'divider',
                    borderRadius: '12px',
                    p: 1.5,
                    transition: 'border-color 150ms ease, background-color 150ms ease',
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  <PresetPreview id={preset.id} />
                  <Stack direction='row' sx={{ justifyContent: 'space-between', alignItems: 'center', mt: 1.5 }}>
                    <Typography variant='subtitle1'>{preset.name}</Typography>
                    {active && <CheckCircleRounded color='primary' sx={{ fontSize: 18 }} />}
                  </Stack>
                  <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                    {t(preset.description)}
                  </Typography>
                </ButtonBase>
              );
            })}
          </Box>
        </SectionCard>

        <SectionCard title={t('明暗模式')} description={t('每套主题都提供浅色和深色两套语义色。')}>
          <ToggleButtonGroup
            exclusive
            value={preferences.mode}
            onChange={(_, value: 'light' | 'dark' | null) => {
              if (value) updatePreferences({ mode: value });
            }}
            aria-label={t('明暗模式')}
            sx={{ mt: 1 }}
          >
            <ToggleButton value='light' sx={{ px: 4, gap: 1 }}>
              <LightModeOutlined fontSize='small' />
              {t('浅色')}
            </ToggleButton>
            <ToggleButton value='dark' sx={{ px: 4, gap: 1 }}>
              <DarkModeOutlined fontSize='small' />
              {t('深色')}
            </ToggleButton>
          </ToggleButtonGroup>
        </SectionCard>

        <Box
          sx={{
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: '12px',
            p: 2.2,
            bgcolor: (theme) => theme.alpha((theme.vars ?? theme).palette.primary.main, 0.025),
          }}
        >
          <Typography variant='subtitle2'>{t('主题来自 DevFox UI')}</Typography>
          <Typography variant='body2' sx={{ color: 'text.secondary', mt: 0.4 }}>
            {t('本项目的视觉基础参考了 DevFox UI（MIT License），并按「这是标题」的品牌与信息结构做了调整。')}
          </Typography>
        </Box>
      </Stack>
    </>
  );
}
