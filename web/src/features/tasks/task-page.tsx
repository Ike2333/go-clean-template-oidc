import { useState } from 'react';
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider,
  LinearProgress, MenuItem, Pagination, Stack, TextField, Typography } from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../auth/auth-context';
import { ActionButton } from '../../components/action-button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { EmptyState } from '../../components/empty-state';
import { useFeedback } from '../../components/feedback';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { createTask, deleteTask, getTask, listTasks, transitionTask, updateTask } from '../../lib/api';
import type { Task, TaskInput, TaskStatus } from '../../lib/api-types';
import { describeApiError } from '../../lib/error-messages';
import { formatDateTime } from '../../lib/format';
import { can, PERMISSIONS as P } from '../../lib/permissions';

const limit = 10;
const labels = { todo: '待开始', in_progress: '进行中', done: '已完成' };
const colors = { todo: 'default', in_progress: 'info', done: 'success' } as const;
const transitions: Record<TaskStatus, TaskStatus[]> = { todo: ['in_progress'], in_progress: ['done', 'todo'], done: [] };
const actions = { todo: '退回待开始', in_progress: '开始任务', done: '完成任务' };
type Target = { id: string } & Partial<Task>;

export default function TaskPage() {
  const { user } = useAuth();
  const notify = useFeedback();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<TaskStatus | ''>('');
  const [editing, setEditing] = useState<Target | null>(null);
  const [removing, setRemoving] = useState<Target | null>(null);
  const [detailId, setDetailId] = useState('');
  const [manualId, setManualId] = useState('');
  const showList = can(user, P.taskList);
  const showTools = can(user, [P.taskDetail, P.taskModify, P.taskTransition, P.taskRemove]);
  const scope = ['tasks', user?.id, user?.currentOrganization?.id];
  const list = useQuery({
    queryKey: [...scope, filter, page],
    queryFn: () => listTasks(limit, (page - 1) * limit, filter || undefined),
    enabled: showList,
  });
  const detail = useQuery({
    queryKey: [...scope, 'detail', detailId],
    queryFn: () => getTask(detailId),
    enabled: Boolean(detailId) && can(user, P.taskDetail),
  });
  const change = useMutation({
    mutationFn: (run: () => Promise<Task | void>) => run(),
    onSuccess: (task) => {
      if (editing && !editing.id) {
        setFilter('');
        setPage(1);
        if (task && !showList) setManualId(task.id);
      } else if (page > 1 && list.data?.tasks.length === 1 && (!task || (filter && task.status !== filter))) {
        setPage(page - 1);
      }
      setEditing(null);
      setRemoving(null);
      notify(task ? '任务已保存' : '任务已删除');
      return client.invalidateQueries({ queryKey: ['tasks', user?.id] });
    },
    onError: (err) => notify(describeApiError(err, '任务操作失败，请刷新后重试。')),
  });

  function tools(task: Target) {
    const disabled = !task.id || change.isPending;
    const next = task.status ? transitions[task.status] : Object.keys(labels) as TaskStatus[];
    return (
      <Stack direction='row' sx={{ flexWrap: 'wrap', gap: 0.5 }}>
        {can(user, P.taskTransition) && next.map((status) => (
          <Button key={status} size='small' disabled={disabled} variant='outlined'
            onClick={() => change.mutate(() => transitionTask(task.id, status))}>{actions[status]}</Button>
        ))}
        {can(user, P.taskDetail) && <Button size='small' disabled={disabled} onClick={() => setDetailId(task.id)}>详情</Button>}
        {can(user, P.taskModify) && <Button size='small' disabled={disabled} onClick={() => setEditing(task)}>编辑</Button>}
        {can(user, P.taskRemove) && <Button size='small' color='error' disabled={disabled} onClick={() => setRemoving(task)}>删除</Button>}
      </Stack>
    );
  }

  return (
    <>
      <PageHeader title='我的任务' description='记录个人待办，跟进任务进度。' action={<>
        {showList && <ActionButton refresh icon={<RefreshRounded />} onClick={() => list.refetch()}>刷新</ActionButton>}
        {can(user, P.taskAdd) && <Button variant='contained' startIcon={<AddRounded />} onClick={() => setEditing({ id: '' })}>新建任务</Button>}
      </>} />
      {showList ? (
        <SectionCard title='任务列表' description={`共 ${list.data?.total ?? 0} 项`} action={
          <TextField select size='small' label='任务状态' sx={{ minWidth: 136 }} value={filter || 'all'}
            onChange={(e) => { setFilter(e.target.value === 'all' ? '' : e.target.value as TaskStatus); setPage(1); }}>
            <MenuItem value='all'>全部状态</MenuItem>
            {Object.entries(labels).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
          </TextField>
        }>
          {list.isFetching && <LinearProgress />}
          {list.isError && <Alert severity='error'>{describeApiError(list.error, '任务加载失败。')}</Alert>}
          {list.isSuccess && !list.data.tasks?.length && <EmptyState title='暂无任务'
            description={filter ? '试试其他任务状态。' : can(user, P.taskAdd) ? '点击「新建任务」添加第一项待办。' : '当前账号还没有任务。'} />}
          <Stack divider={<Divider />}>
            {list.data?.tasks?.map((task) => (
              <Stack key={task.id} direction={{ xs: 'column', md: 'row' }}
                sx={{ gap: 2, justifyContent: 'space-between', alignItems: { md: 'center' }, py: 2.25 }}>
                <Box sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                  <Stack direction='row' sx={{ gap: 1.5, alignItems: 'center' }}>
                    <Chip size='small' label={labels[task.status]} color={colors[task.status]} />
                    <Typography variant='subtitle1'>{task.title}</Typography>
                  </Stack>
                  {task.description && <Typography variant='body2' sx={{ mt: 1, whiteSpace: 'pre-wrap' }}>{task.description}</Typography>}
                  <Typography variant='caption' color='text.secondary'>更新于 {formatDateTime(task.updated_at)}</Typography>
                </Box>
                {showTools && tools(task)}
              </Stack>
            ))}
          </Stack>
          {(list.data?.total ?? 0) > limit && <Pagination sx={{ mt: 2 }} page={page}
            count={Math.ceil((list.data?.total ?? 0) / limit)} onChange={(_, value) => setPage(value)} />}
        </SectionCard>
      ) : (
        <SectionCard title={showTools ? '按任务 ID 操作' : '新建个人任务'} description='当前角色未获任务列表权限。'>
          {(showTools || manualId) && <TextField label='任务 ID' fullWidth value={manualId} sx={{ mb: 2 }}
            onChange={(e) => setManualId(e.target.value.trim())} />}
          {showTools && tools({ id: manualId })}
        </SectionCard>
      )}
      {editing && <TaskEditor task={editing} busy={change.isPending} close={() => setEditing(null)}
        save={(input) => change.mutate(() => editing.id ? updateTask(editing.id, input) : createTask(input))} />}
      <Dialog open={Boolean(detailId)} fullWidth maxWidth='sm' onClose={() => setDetailId('')}>
        <DialogTitle>任务详情</DialogTitle>
        <DialogContent sx={{ overflowWrap: 'anywhere' }}>
          {detail.isPending && <LinearProgress />}
          {detail.isError && <Alert severity='error'>{describeApiError(detail.error, '无法查看该任务。')}</Alert>}
          {detail.data && <Stack sx={{ gap: 1.5 }}>
            <Typography variant='h4'>{detail.data.title}</Typography>
            <Typography sx={{ whiteSpace: 'pre-wrap' }}>{detail.data.description || '无描述'}</Typography>
            <Typography variant='body2'>{labels[detail.data.status]} · 创建于 {formatDateTime(detail.data.created_at)}</Typography>
            <Typography variant='caption'>任务 ID　{detail.data.id}</Typography>
          </Stack>}
        </DialogContent>
        <DialogActions><Button onClick={() => setDetailId('')}>关闭</Button></DialogActions>
      </Dialog>
      <ConfirmDialog open={Boolean(removing)} title='删除任务' confirmLabel='确认删除' confirmColor='error'
        description={`删除「${removing?.title || removing?.id}」后无法恢复。`} loading={change.isPending}
        onClose={() => setRemoving(null)} onConfirm={() => removing && change.mutate(() => deleteTask(removing.id))} />
    </>
  );
}

function TaskEditor({ task, busy, close, save }: { task: Target; busy: boolean; close: () => void; save: (input: TaskInput) => void }) {
  const [title, setTitle] = useState(task.title ?? '');
  const [description, setDescription] = useState(task.description ?? '');
  return (
    <Dialog open fullWidth maxWidth='sm' onClose={busy ? undefined : close}>
      <DialogTitle>{task.id ? '编辑任务' : '新建任务'}</DialogTitle>
      <DialogContent>
        <Stack sx={{ gap: 2.5, pt: 1 }}>
          <TextField required autoFocus label='任务标题' value={title} onChange={(e) => setTitle(e.target.value)}
            slotProps={{ htmlInput: { maxLength: 255 } }} />
          <TextField multiline rows={4} label='任务描述' value={description} onChange={(e) => setDescription(e.target.value)}
            slotProps={{ htmlInput: { maxLength: 1000 } }} helperText={`${description.length} / 1000`} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={close}>取消</Button>
        <Button variant='contained' loading={busy} disabled={!title.trim()} onClick={() => save({ title: title.trim(), description })}>保存</Button>
      </DialogActions>
    </Dialog>
  );
}
