/** Projects: cards with how far each one is, and a board of tasks for each project. */
import { projectSchema, TASK_STAGE_NAMES, TASK_STAGES, type TaskStage } from '@oboo/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, CalendarDays, Check, FolderKanban, Plus, Trash } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { PartnerSelect } from '../../components/PartnerSelect';
import { inkOf } from '../../components/screens/follow';
import { Band } from '../../components/screens/Band';
import { AreaField, SelectField, TextField } from '../../components/screens/form';
import { Failed } from '../../components/screens/RecordPage';
import { Button, Card, EmptyState, Input, Modal, PageLoader } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, localToday, plural } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { useSession } from '../../lib/session';
import { Initial, useTeam } from './shared';

interface ProjectCard {
  id: string;
  name: string;
  partnerName: string | null;
  deadline: string | null;
  status: 'active' | 'done';
  tasks: number;
  done: number;
}
interface Task {
  id: string;
  title: string;
  stage: TaskStage;
  position: number;
  assigneeId: string | null;
  assigneeName: string | null;
  dueDate: string | null;
}
interface Project {
  id: string;
  name: string;
  partnerId: string | null;
  partnerName: string | null;
  deadline: string | null;
  description: string | null;
  status: 'active' | 'done';
  tasks: Task[];
}

const STAGE_COLOURS: Record<TaskStage, string> = { todo: '#1d5fa6', doing: '#d99a00', done: '#2f9e66' };

export function Projects() {
  const { can } = useSession();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const { data, error, refetch } = useQuery({
    queryKey: ['projects', 'list'],
    queryFn: () => api.get<{ items: ProjectCard[] }>('/projects'),
  });
  if (!data) return error ? <Failed error={error} retry={refetch} /> : <PageLoader />;
  const active = data.items.filter((p) => p.status === 'active');
  const open = active.reduce((n, p) => n + p.tasks - p.done, 0);
  return (
    <>
      <Band
        app="projects"
        title="Projects"
        news={
          data.items.length
            ? `${plural(active.length, 'project')} running, ${plural(open, 'task')} still to do.`
            : 'Plan the work: what has to be done, who does it, and by when.'
        }
        actions={
          can('projects.write') && (
            <Button className="h-11" onClick={() => setAdding(true)}>
              <Plus className="size-4" aria-hidden />
              New project
            </Button>
          )
        }
      />
      {data.items.length === 0 ? (
        <div className="mt-5">
          <EmptyState
            icon={<FolderKanban className="size-5" />}
            title="No projects yet"
            text="Start one for a customer's order, a new shop or anything with steps."
          />
        </div>
      ) : (
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.items.map((p) => {
            const share = p.tasks ? Math.round((p.done / p.tasks) * 100) : 0;
            const late = p.status === 'active' && p.deadline && p.deadline < localToday();
            return (
              <li key={p.id}>
                <Link
                  to={`/projects/${p.id}`}
                  className="block h-full rounded-xl border border-neutral-200 bg-white p-4 shadow-card transition-colors hover:border-brand-300"
                  style={{ borderTop: `6px solid ${inkOf(p.name)}` }}
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block font-semibold text-neutral-900 [overflow-wrap:anywhere]">
                        {p.name}
                      </span>
                      <span className="block text-sm text-neutral-600">
                        {p.partnerName ?? 'For the company'}
                      </span>
                    </span>
                    {p.status === 'done' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
                        <Check className="size-3.5" aria-hidden /> Done
                      </span>
                    )}
                  </span>
                  <span className="mt-4 block h-2.5 overflow-hidden rounded-full bg-neutral-100" aria-hidden>
                    <span
                      className="block h-full rounded-full bg-emerald-600"
                      style={{ width: `${share}%` }}
                    />
                  </span>
                  <span className="mt-2 flex justify-between text-sm text-neutral-700">
                    <span>
                      {p.done} of {plural(p.tasks, 'task')} done
                    </span>
                    {p.deadline && (
                      <span className={late ? 'font-medium text-rose-700' : ''}>
                        {late ? 'Late, ' : ''}
                        {formatDate(p.deadline)}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {adding && (
        <ProjectForm onClose={() => setAdding(false)} onSaved={(p) => navigate(`/projects/${p.id}`)} />
      )}
    </>
  );
}

function ProjectForm({
  project,
  onClose,
  onSaved,
}: {
  project?: Project;
  onClose: () => void;
  onSaved: (p: Project) => void;
}) {
  const { has } = useSession();
  const [v, setV] = useState({
    name: project?.name ?? '',
    partnerId: project?.partnerId ?? '',
    deadline: project?.deadline ?? '',
    description: project?.description ?? '',
  });
  const set = (patch: Partial<typeof v>) => setV({ ...v, ...patch });
  const save = useApiMutation(
    () => (project ? api.patch<Project>(`/projects/${project.id}`, v) : api.post<Project>('/projects', v)),
    {
      invalidate: [['projects']],
      success: (p) => `${p.name} saved`,
      onSuccess: (p) => {
        onSaved(p);
        onClose();
      },
    },
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (projectSchema.safeParse(v).success) save.mutate(undefined);
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={project ? project.name : 'New project'}
      footer={
        <>
          <Button variant="secondary" className="h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="project-form" className="h-11" loading={save.isPending}>
            {project ? 'Save' : 'Start project'}
          </Button>
        </>
      }
    >
      <form id="project-form" onSubmit={submit} className="space-y-4">
        <TextField
          label="Name"
          required
          maxLength={120}
          autoFocus
          placeholder="Eid collection"
          value={v.name}
          onChange={(name) => set({ name })}
        />
        {has('contacts') && (
          <PartnerSelect
            label="For a customer"
            role="customer"
            empty="For the company itself"
            value={v.partnerId}
            onChange={(partnerId) => set({ partnerId })}
          />
        )}
        <TextField
          label="Deadline"
          type="date"
          value={v.deadline}
          onChange={(deadline) => set({ deadline })}
        />
        <AreaField
          label="What is it about"
          maxLength={2000}
          value={v.description}
          onChange={(description) => set({ description })}
        />
      </form>
    </Modal>
  );
}

export function ProjectBoard() {
  const { id = '' } = useParams();
  const { can } = useSession();
  const queryClient = useQueryClient();
  const writable = can('projects.write');
  const [editing, setEditing] = useState(false);
  const [task, setTask] = useState<Task | null>(null);
  const [title, setTitle] = useState('');
  const key = ['projects', 'board', id];
  const { data, error, refetch } = useQuery({
    queryKey: key,
    queryFn: () => api.get<Project>(`/projects/${id}`),
  });
  const show = (p: Project) => queryClient.setQueryData(key, p);
  const add = useApiMutation(() => api.post<Project>(`/projects/${id}/tasks`, { title }), {
    invalidate: [['projects', 'list']],
    onSuccess: (p) => {
      show(p);
      setTitle('');
    },
  });
  const move = useApiMutation(
    (m: { task: string; stage: TaskStage }) =>
      api.patch<Project>(`/projects/tasks/${m.task}`, { stage: m.stage }),
    {
      invalidate: [['projects', 'list']],
      onSuccess: show,
    },
  );
  const finish = useApiMutation(
    (status: 'active' | 'done') => api.patch<Project>(`/projects/${id}`, { status }),
    {
      invalidate: [['projects', 'list']],
      success: (p) => (p.status === 'done' ? `${p.name} is done` : `${p.name} is open again`),
      onSuccess: show,
    },
  );
  if (!data)
    return error ? (
      <Failed back="/projects" backText="Projects" error={error} retry={refetch} />
    ) : (
      <PageLoader />
    );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim()) add.mutate(undefined);
  };
  const left = data.tasks.filter((t) => t.stage !== 'done').length;
  return (
    <>
      <Link
        to="/projects"
        className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-neutral-700 hover:text-brand-800"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Projects
      </Link>
      <Band
        app="projects"
        title={data.name}
        news={
          <>
            {data.partnerName ? `For ${data.partnerName}. ` : ''}
            {data.status === 'done'
              ? 'This project is done.'
              : data.tasks.length
                ? `${plural(left, 'task')} still to do${data.deadline ? `, deadline ${formatDate(data.deadline)}` : ''}.`
                : 'Write the first task below.'}
          </>
        }
        actions={
          writable && (
            <>
              <Button variant="secondary" className="h-11" onClick={() => setEditing(true)}>
                Change
              </Button>
              <Button
                className="h-11"
                loading={finish.isPending}
                onClick={() => finish.mutate(data.status === 'done' ? 'active' : 'done')}
              >
                {data.status === 'done' ? 'Open again' : 'Mark project done'}
              </Button>
            </>
          )
        }
      />
      {writable && data.status === 'active' && (
        <form onSubmit={submit} className="mt-5 flex gap-2">
          <Input
            aria-label="New task"
            placeholder="A new task, such as: buy fabric"
            maxLength={200}
            className="h-11 flex-1"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Button type="submit" className="h-11" loading={add.isPending} disabled={!title.trim()}>
            <Plus className="size-4" aria-hidden />
            Add task
          </Button>
        </form>
      )}
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        {TASK_STAGES.map((stage, i) => {
          const tasks = data.tasks.filter((t) => t.stage === stage);
          return (
            <section
              key={stage}
              aria-label={TASK_STAGE_NAMES[stage]}
              className="rounded-xl bg-neutral-50 p-3"
            >
              <h2 className="mb-3 flex items-center gap-2 px-1 font-semibold text-neutral-900">
                <span
                  className="size-3 rounded-full"
                  style={{ background: STAGE_COLOURS[stage] }}
                  aria-hidden
                />
                {TASK_STAGE_NAMES[stage]}
                <span className="text-sm font-normal text-neutral-600">{tasks.length}</span>
              </h2>
              <ul className="space-y-2">
                {tasks.map((t) => (
                  <li key={t.id}>
                    <Card className="p-3">
                      <button
                        type="button"
                        className="block w-full text-left"
                        onClick={() => setTask(t)}
                        disabled={!writable}
                      >
                        <span
                          className={`block font-medium [overflow-wrap:anywhere] ${stage === 'done' ? 'text-neutral-500 line-through' : 'text-neutral-900'}`}
                        >
                          {t.title}
                        </span>
                        <span className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-neutral-600">
                          {t.assigneeName && (
                            <span className="inline-flex items-center gap-1.5">
                              <Initial name={t.assigneeName} size={7} />
                              {t.assigneeName}
                            </span>
                          )}
                          {t.dueDate && (
                            <span
                              className={`inline-flex items-center gap-1 ${stage !== 'done' && t.dueDate < localToday() ? 'font-medium text-rose-700' : ''}`}
                            >
                              <CalendarDays className="size-3.5" aria-hidden />
                              {formatDate(t.dueDate)}
                            </span>
                          )}
                        </span>
                      </button>
                      {writable && (
                        <span className="mt-2 flex justify-between gap-2">
                          {i > 0 ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-9"
                              disabled={move.isPending}
                              onClick={() => move.mutate({ task: t.id, stage: TASK_STAGES[i - 1] })}
                            >
                              <ArrowLeft className="size-4" aria-hidden />
                              {TASK_STAGE_NAMES[TASK_STAGES[i - 1]]}
                            </Button>
                          ) : (
                            <span />
                          )}
                          {i < TASK_STAGES.length - 1 && (
                            <Button
                              variant="secondary"
                              size="sm"
                              className="h-9"
                              disabled={move.isPending}
                              onClick={() => move.mutate({ task: t.id, stage: TASK_STAGES[i + 1] })}
                            >
                              {TASK_STAGE_NAMES[TASK_STAGES[i + 1]]}
                              <ArrowRight className="size-4" aria-hidden />
                            </Button>
                          )}
                        </span>
                      )}
                    </Card>
                  </li>
                ))}
                {!tasks.length && <li className="px-1 py-3 text-sm text-neutral-500">Nothing here.</li>}
              </ul>
            </section>
          );
        })}
      </div>
      {editing && <ProjectForm project={data} onClose={() => setEditing(false)} onSaved={show} />}
      {task && <TaskForm task={task} onClose={() => setTask(null)} onSaved={show} />}
    </>
  );
}

function TaskForm({
  task,
  onClose,
  onSaved,
}: {
  task: Task;
  onClose: () => void;
  onSaved: (p: Project) => void;
}) {
  const team = useTeam().data ?? [];
  const [v, setV] = useState({
    title: task.title,
    assigneeId: task.assigneeId ?? '',
    dueDate: task.dueDate ?? '',
    stage: task.stage,
  });
  const done = (p: Project) => {
    onSaved(p);
    onClose();
  };
  const save = useApiMutation(() => api.patch<Project>(`/projects/tasks/${task.id}`, v), {
    invalidate: [['projects', 'list']],
    success: 'Task saved',
    onSuccess: done,
  });
  const remove = useApiMutation(() => api.delete<Project>(`/projects/tasks/${task.id}`), {
    invalidate: [['projects', 'list']],
    success: 'Task removed',
    onSuccess: done,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (v.title.trim()) save.mutate(undefined);
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Task"
      footer={
        <>
          <Button
            variant="ghost"
            className="mr-auto h-11"
            loading={remove.isPending}
            onClick={() => remove.mutate(undefined)}
          >
            <Trash className="size-4" aria-hidden />
            Remove
          </Button>
          <Button type="submit" form="task-form" className="h-11" loading={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form id="task-form" onSubmit={submit} className="space-y-4">
        <TextField
          label="What has to be done"
          required
          maxLength={200}
          value={v.title}
          onChange={(title) => setV({ ...v, title })}
        />
        <SelectField
          label="Who does it"
          value={v.assigneeId}
          onChange={(assigneeId) => setV({ ...v, assigneeId })}
        >
          <option value="">Nobody yet</option>
          {team.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="By when"
            type="date"
            value={v.dueDate}
            onChange={(dueDate) => setV({ ...v, dueDate })}
          />
          <SelectField
            label="Column"
            value={v.stage}
            onChange={(stage) => setV({ ...v, stage: stage as TaskStage })}
          >
            {TASK_STAGES.map((s) => (
              <option key={s} value={s}>
                {TASK_STAGE_NAMES[s]}
              </option>
            ))}
          </SelectField>
        </div>
      </form>
    </Modal>
  );
}
