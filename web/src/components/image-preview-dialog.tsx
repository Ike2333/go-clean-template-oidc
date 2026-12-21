import { useTranslation } from '../i18n';
import { useId } from 'react';
import { Box, Dialog, DialogTitle, IconButton } from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';

const MAX_IMAGE_WIDTH = 'min(92vw, 1400px)';
const MAX_IMAGE_HEIGHT = '88vh';

/**
 * Full-size image preview used by the avatar and organization logo forms.
 * <p>
 * The dialog paper shrinks to the image, so clicking anywhere outside the image
 * (the modal backdrop) dismisses the preview. The close button sits in the
 * image's top-right corner. Clicking the image itself keeps the preview open.
 */
export function ImagePreviewDialog({
  imageUrl,
  alt,
  onClose,
}: {
  imageUrl: string;
  alt: string;
  onClose: () => void;
}) {
  const t = useTranslation();
  const titleId = useId();

  return (
    <Dialog
      open
      onClose={onClose}
      maxWidth={false}
      aria-labelledby={titleId}
      slotProps={{
        backdrop: {
          sx: { backgroundColor: 'rgba(0, 0, 0, 0.86)' },
        },
        paper: {
          sx: {
            '--_dialogMargin': '0px',
            m: 0,
            maxWidth: 'none',
            maxHeight: 'none',
            overflow: 'visible',
            backgroundColor: 'transparent',
            backgroundImage: 'none',
            boxShadow: 'none',
          },
        },
      }}
    >
      <DialogTitle
        id={titleId}
        sx={{
          position: 'absolute',
          width: 1,
          height: 1,
          p: 0,
          m: 0,
          overflow: 'hidden',
          clip: 'rect(0 0 0 0)',
          whiteSpace: 'nowrap',
          border: 0,
        }}
      >
        {t('{alt}大图预览', { alt })}
      </DialogTitle>

      <Box sx={{ position: 'relative', display: 'flex', maxWidth: MAX_IMAGE_WIDTH, maxHeight: MAX_IMAGE_HEIGHT }}>
        <Box
          component='img'
          src={imageUrl}
          alt={alt}
          sx={{
            display: 'block',
            width: 'auto',
            height: 'auto',
            maxWidth: MAX_IMAGE_WIDTH,
            maxHeight: MAX_IMAGE_HEIGHT,
            objectFit: 'contain',
            borderRadius: 1,
            backgroundColor: 'background.paper',
          }}
        />
        <IconButton
          aria-label={t('关闭预览')}
          onClick={onClose}
          sx={{
            position: 'absolute',
            top: 8,
            right: 8,
            color: '#fff',
            backgroundColor: 'rgba(0, 0, 0, 0.55)',
            '&:hover': { backgroundColor: 'rgba(0, 0, 0, 0.75)' },
          }}
        >
          <CloseRounded />
        </IconButton>
      </Box>
    </Dialog>
  );
}
