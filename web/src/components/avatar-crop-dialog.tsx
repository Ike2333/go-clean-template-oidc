import { translate as tr, useTranslation } from '../i18n';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material';
import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined';
import { ActionButton } from './action-button';

const MAX_UPLOAD_BYTES = 1_048_576;
const MAX_OUTPUT_SIDE = 800;
const MAX_ZOOM = 4;

interface ViewState {
  zoom: number;
  x: number;
  y: number;
}

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  startView: ViewState;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error(tr('生成图片失败。')))),
      'image/jpeg',
      quality,
    );
  });
}

async function compressImage(canvas: HTMLCanvasElement): Promise<Blob> {
  let current = canvas;
  let blob = await toBlob(current, 0.9);
  for (const quality of [0.8, 0.7, 0.6, 0.5, 0.4]) {
    if (blob.size <= MAX_UPLOAD_BYTES) break;
    blob = await toBlob(current, quality);
  }
  while (blob.size > MAX_UPLOAD_BYTES && current.width > 320) {
    const next = document.createElement('canvas');
    next.width = Math.max(320, Math.round(current.width * 0.85));
    next.height = next.width;
    const context = next.getContext('2d');
    if (!context) throw new Error(tr('浏览器不支持图片处理。'));
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(current, 0, 0, next.width, next.height);
    current = next;
    blob = await toBlob(current, 0.7);
  }
  if (blob.size > MAX_UPLOAD_BYTES) {
    throw new Error(tr('压缩后的图片仍超过 1MB，请换一张图片。'));
  }
  return blob;
}

/**
 * Square crop editor shared by user avatars and organization logos.
 * <p>
 * The square is the actual crop region. Avatar mode additionally draws an
 * inscribed circle and dims the corners as a preview; logo mode shows the plain
 * square frame because organization logos are rendered as rounded squares.
 * Users zoom the image with the wheel and pan it by dragging. Pan/zoom writes
 * transforms directly to the image element inside a requestAnimationFrame, so
 * pointer moves never re-render this MUI dialog tree.
 */
export function AvatarCropDialog({
  imageUrl,
  title = tr('裁剪头像'),
  shape = 'circle',
  onClose,
  onUpload,
}: {
  imageUrl: string;
  title?: string;
  shape?: 'circle' | 'square';
  onClose: () => void;
  onUpload: (blob: Blob) => Promise<void>;
}) {
  const t = useTranslation();
  const isCircle = shape === 'circle';
  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [containerElement, setContainerElement] = useState<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const viewRef = useRef<ViewState>({ zoom: 1, x: 0, y: 0 });
  const frameRef = useRef<number | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [containerSize, setContainerSize] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const next = new Image();
    next.onload = () => {
      if (!cancelled) setImage(next);
    };
    next.onerror = () => {
      if (!cancelled) setLoadError(true);
    };
    next.src = imageUrl;
    return () => {
      cancelled = true;
      next.onload = null;
      next.onerror = null;
    };
  }, [imageUrl]);

  const setContainerNode = useCallback((element: HTMLDivElement | null) => {
    containerRef.current = element;
    setContainerElement(element);
  }, []);

  // The dialog content mounts after its enter transition, so observe the node
  // through a ref callback instead of running only once on component mount.
  useEffect(() => {
    if (!containerElement) return;
    const update = () => setContainerSize(containerElement.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(containerElement);
    return () => observer.disconnect();
  }, [containerElement]);

  const baseScale = useMemo(() => {
    if (!image || containerSize <= 0) return 1;
    return Math.max(containerSize / image.naturalWidth, containerSize / image.naturalHeight);
  }, [containerSize, image]);

  const applyTransform = useCallback(() => {
    const element = imageRef.current;
    if (!element) return;
    const { zoom, x, y } = viewRef.current;
    element.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${zoom})`;
  }, []);

  const scheduleTransform = useCallback(() => {
    if (frameRef.current !== null) return;
    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null;
      applyTransform();
    });
  }, [applyTransform]);

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
    };
  }, []);

  const clampView = useCallback(
    (next: ViewState): ViewState => {
      if (!image || containerSize <= 0) return next;
      const zoom = clamp(next.zoom, 1, MAX_ZOOM);
      const scale = baseScale * zoom;
      const maxX = Math.max(0, (image.naturalWidth * scale - containerSize) / 2);
      const maxY = Math.max(0, (image.naturalHeight * scale - containerSize) / 2);
      return {
        zoom,
        x: clamp(next.x, -maxX, maxX),
        y: clamp(next.y, -maxY, maxY),
      };
    },
    [baseScale, containerSize, image],
  );

  // Apply the current transform whenever the image or measured layout changes.
  useLayoutEffect(() => {
    viewRef.current = clampView(viewRef.current);
    applyTransform();
  }, [applyTransform, clampView]);

  // Wheel zoom needs a non-passive native listener so preventDefault works.
  useEffect(() => {
    const element = containerRef.current;
    if (!element || !image) return;
    const handler = (event: WheelEvent) => {
      event.preventDefault();
      viewRef.current = clampView({
        ...viewRef.current,
        zoom: viewRef.current.zoom * Math.exp(-event.deltaY * 0.0015),
      });
      scheduleTransform();
    };
    element.addEventListener('wheel', handler, { passive: false });
    return () => element.removeEventListener('wheel', handler);
  }, [clampView, image, scheduleTransform]);

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!image || submitting) return;
    event.preventDefault();
    containerRef.current?.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startView: { ...viewRef.current },
    };
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !image) return;
    viewRef.current = clampView({
      zoom: drag.startView.zoom,
      x: drag.startView.x + (event.clientX - drag.startX),
      y: drag.startView.y + (event.clientY - drag.startY),
    });
    scheduleTransform();
  }

  function endDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    scheduleTransform();
    if (containerRef.current?.hasPointerCapture(event.pointerId)) {
      containerRef.current.releasePointerCapture(event.pointerId);
    }
  }

  function renderCroppedCanvas(): HTMLCanvasElement {
    if (!image) throw new Error(t('图片尚未加载完成。'));
    const view = viewRef.current;
    const scale = baseScale * view.zoom;
    const imageLeft = containerSize / 2 + view.x - (image.naturalWidth * scale) / 2;
    const imageTop = containerSize / 2 + view.y - (image.naturalHeight * scale) / 2;
    const sourceSide = Math.min(containerSize / scale, image.naturalWidth, image.naturalHeight);
    if (sourceSide <= 0) throw new Error(t('裁剪区域无效。'));

    const sourceX = clamp(-imageLeft / scale, 0, Math.max(0, image.naturalWidth - sourceSide));
    const sourceY = clamp(-imageTop / scale, 0, Math.max(0, image.naturalHeight - sourceSide));
    const outputSide = Math.max(1, Math.min(MAX_OUTPUT_SIDE, Math.round(sourceSide)));

    const canvas = document.createElement('canvas');
    canvas.width = outputSide;
    canvas.height = outputSide;
    const context = canvas.getContext('2d');
    if (!context) throw new Error(t('浏览器不支持图片裁剪。'));
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, sourceX, sourceY, sourceSide, sourceSide, 0, 0, outputSide, outputSide);
    return canvas;
  }

  async function handleConfirm() {
    if (!image || submitting) return;
    setSubmitting(true);
    setError(null);
    let uploaded = false;
    try {
      const canvas = renderCroppedCanvas();
      const blob = await compressImage(canvas);
      await onUpload(blob);
      uploaded = true;
    } catch (cause) {
      // ApiError.message is frontend-owned; the server's problem detail is never rendered.
      setError(cause instanceof Error ? cause.message : t('图片处理失败，请重试。'));
    } finally {
      setSubmitting(false);
      if (uploaded) onClose();
    }
  }

  const displayWidth = image ? image.naturalWidth * baseScale : 0;
  const displayHeight = image ? image.naturalHeight * baseScale : 0;

  return (
    <Dialog
      open
      onClose={submitting ? undefined : onClose}
      maxWidth='sm'
      fullWidth
      aria-labelledby='image-crop-title'
    >
      <DialogTitle id='image-crop-title'>{title}</DialogTitle>
      <DialogContent>
        <Stack sx={{ gap: 2 }}>
          {error && (
            <Alert severity='error' role='alert'>
              {error}
            </Alert>
          )}
          {loadError && <Alert severity='error'>{t('无法读取这张图片，请换一张 JPG、PNG 或 WebP 图片。')}</Alert>}

          <Box
            ref={setContainerNode}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            sx={{
              position: 'relative',
              width: '100%',
              maxWidth: 360,
              aspectRatio: '1',
              mx: 'auto',
              overflow: 'hidden',
              contain: 'paint',
              borderRadius: 0,
              bgcolor: '#121212',
              touchAction: 'none',
              cursor: 'grab',
              '&:active': { cursor: 'grabbing' },
            }}
          >
            {image && (
              <img
                ref={imageRef}
                src={imageUrl}
                alt={isCircle ? t('待裁剪头像') : t('待裁剪组织 Logo')}
                draggable={false}
                style={{
                  position: 'absolute',
                  left: (containerSize - displayWidth) / 2,
                  top: (containerSize - displayHeight) / 2,
                  width: displayWidth,
                  height: displayHeight,
                  maxWidth: 'none',
                  userSelect: 'none',
                  pointerEvents: 'none',
                  transformOrigin: 'center center',
                  willChange: 'transform',
                  backfaceVisibility: 'hidden',
                }}
              />
            )}

            {image && isCircle && (
              <Box
                aria-hidden='true'
                sx={{
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                  background:
                    'radial-gradient(circle closest-side, transparent calc(100% - 2px), rgba(0,0,0,0.55) calc(100% - 2px))',
                }}
              />
            )}

            {image && isCircle && (
              <Box
                aria-hidden='true'
                data-testid='crop-circle-guide'
                sx={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: '50%',
                  border: '2px solid rgba(255,255,255,0.95)',
                  pointerEvents: 'none',
                }}
              />
            )}

            {image && !isCircle && (
              <Box
                aria-hidden='true'
                data-testid='crop-square-guide'
                sx={{
                  position: 'absolute',
                  inset: 0,
                  pointerEvents: 'none',
                  boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.95)',
                }}
              />
            )}

            {!image && !loadError && (
              <Stack sx={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', gap: 1 }}>
                <CircularProgress size={24} />
                <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                  {t('正在读取图片…')}
                </Typography>
              </Stack>
            )}
          </Box>

          <Typography variant='caption' sx={{ color: 'text.secondary', textAlign: 'center' }}>
            {isCircle
              ? t('正方形裁剪区内接圆形为头像预览')
              : t('正方形裁剪区即为组织 Logo 预览')}
            {t(' · 滚轮缩放图片 · 拖拽图片调整位置')}
            <br />
            {t('最终上传为正方形，最大 800×800，JPEG 且不超过 1MB。')}
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={submitting}>
          {t('取消')}
        </Button>
        <ActionButton
          variant='contained'
          icon={<CloudUploadOutlined />}
          loading={submitting}
          loadingLabel={t('上传中…')}
          disabled={!image}
          onClick={handleConfirm}
        >
          {isCircle ? t('上传头像') : t('上传 Logo')}
        </ActionButton>
      </DialogActions>
    </Dialog>
  );
}
