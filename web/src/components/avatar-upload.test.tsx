import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AvatarUpload } from './avatar-upload';
import { getMe, removeAvatar } from '../lib/api';
import type { AvatarCropDialog } from './avatar-crop-dialog';

vi.mock('../lib/api', async (importOriginal) => ({
  ...await importOriginal<typeof import('../lib/api')>(),
  removeAvatar: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('./avatar-crop-dialog', () => ({
  AvatarCropDialog: ({ onUpload }: Parameters<typeof AvatarCropDialog>[0]) => (
    <button onClick={() => void onUpload(new Blob(['jpeg'], { type: 'image/jpeg' }))}>确认裁剪</button>
  ),
}));

describe('AvatarUpload', () => {
  it('accepts large originals, presigns the cropped JPEG and refreshes /me only after confirmation', async () => {
    const uploadUrl = 'https://storage.example/upload';
    let finishConfirm!: (response: Response) => void;
    const confirm = new Promise<Response>((resolve) => { finishConfirm = resolve; });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ uploadUrl, method: 'PUT', headers: {}, objectKey: 'me/avatar/1/test.jpg' }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockReturnValueOnce(confirm)
      .mockResolvedValueOnce(Response.json({ avatar: 'https://storage.example/avatar.jpg' }));
    vi.stubGlobal('fetch', fetchMock);
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:crop-preview');
    try {
      render(<AvatarUpload value={null} name='张三' onChanged={getMe} />);
      const source = new File(['source'], 'source.png', { type: 'image/png' });
      Object.defineProperty(source, 'size', { value: 12 * 1024 * 1024 });
      await userEvent.upload(screen.getByLabelText('选择头像图片'), source);
      expect(createUrl).toHaveBeenCalledWith(source);
      expect(fetchMock).not.toHaveBeenCalled();
      await userEvent.click(screen.getByRole('button', { name: '确认裁剪' }));
      expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ contentType: 'image/jpeg', size: 4 });
      expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/v1/me/avatar/presign', uploadUrl, '/v1/me/avatar/confirm']);
      finishConfirm(new Response(null, { status: 204 }));
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
      expect(fetchMock.mock.calls[3][0]).toBe('/v1/me');
    } finally {
      createUrl.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('offers only upload for the default avatar and opens the picker from the menu', async () => {
    render(<AvatarUpload value={null} name='张三' onChanged={vi.fn()} />);

    const input = screen.getByLabelText('选择头像图片') as HTMLInputElement;
    const picker = vi.spyOn(input, 'click').mockImplementation(() => {});

    await userEvent.click(screen.getByRole('button', { name: '头像操作' }));
    expect(picker).not.toHaveBeenCalled();
    expect(screen.queryByRole('menuitem', { name: '移除图片' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('menuitem', { name: '上传图片' }));
    expect(picker).toHaveBeenCalledTimes(1);
  });

  it('requires confirmation before removing an existing avatar and refreshes the profile', async () => {
    const onChanged = vi.fn().mockResolvedValue(undefined);
    render(<AvatarUpload value='https://example.com/avatar.png' name='张三' onChanged={onChanged} />);

    await userEvent.click(screen.getByRole('button', { name: '头像操作' }));
    expect(screen.getByRole('menuitem', { name: '上传图片' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('menuitem', { name: '移除图片' }));
    expect(screen.getByRole('dialog', { name: '移除头像' })).toBeInTheDocument();
    expect(removeAvatar).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: '取消' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(removeAvatar).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: '头像操作' }));
    await userEvent.click(screen.getByRole('menuitem', { name: '移除图片' }));
    await userEvent.click(screen.getByRole('button', { name: '确认移除' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(removeAvatar).toHaveBeenCalledTimes(1);
  });
});
