/** Employees: the team, by department. Managers and admins add and change people. */
import { employeeSchema } from '@oboo/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus, UserRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Band } from '../../components/screens/Band';
import { AreaField, SelectField, TextField } from '../../components/screens/form';
import { Failed } from '../../components/screens/RecordPage';
import { Records, RowTitle, type Col } from '../../components/screens/Records';
import { NoMatch, Pills, SearchBox, Tools } from '../../components/screens/tools';
import { Badge, Button, EmptyState, Modal, PageLoader } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, plural } from '../../lib/format';
import { useApiMutation } from '../../lib/hooks';
import { useFilters } from '../../lib/records';
import { useSession } from '../../lib/session';
import { Initial, openLink } from './shared';

interface Employee {
  id: string;
  name: string;
  jobTitle: string | null;
  department: string | null;
  email: string | null;
  phone: string | null;
  startDate: string | null;
  status: 'active' | 'left';
  notes: string | null;
}
interface EmployeeList {
  items: Employee[];
  counts: { active: number; left: number };
  departments: string[];
}

const START = { find: '', status: 'active', department: '', open: '' };

const COLS: Col<Employee>[] = [
  {
    key: 'name',
    head: 'Name',
    on: 'title',
    cell: (e) => (
      <span className="flex items-center gap-3">
        <Initial name={e.name} />
        <span className="min-w-0">
          <RowTitle small={e.jobTitle ?? undefined}>{e.name}</RowTitle>
        </span>
      </span>
    ),
  },
  {
    key: 'department',
    head: 'Department',
    on: 'side',
    cell: (e) => e.department && <Badge tone="brand">{e.department}</Badge>,
  },
  {
    key: 'phone',
    head: 'Phone',
    cell: (e) =>
      e.phone && (
        <a href={`tel:${e.phone.replace(/[^\d+*#]/g, '')}`} className="text-neutral-700 hover:underline">
          {e.phone}
        </a>
      ),
  },
  { key: 'email', head: 'Email', on: 'hide', cell: (e) => e.email },
  { key: 'start', head: 'Started', cell: (e) => e.startDate && formatDate(e.startDate) },
];

export function Employees() {
  const { can } = useSession();
  const writable = can('hr.write');
  const [f, setFilters] = useFilters(START);
  const [adding, setAdding] = useState(false);
  const search = f.find.trim();
  const query = new URLSearchParams({
    limit: '200',
    status: f.status,
    ...(search && { search }),
    ...(f.department && { department: f.department }),
  }).toString();
  const { data, error, refetch } = useQuery({
    queryKey: ['hr', 'employees', query],
    queryFn: () => api.get<EmployeeList>(`/hr/employees?${query}`),
    placeholderData: keepPreviousData,
  });
  if (!data) return error ? <Failed error={error} retry={refetch} /> : <PageLoader />;
  const { items, counts, departments } = data;
  const opened = f.open ? items.find((e) => e.id === f.open) : undefined;
  return (
    <>
      <Band
        app="hr"
        title="Employees"
        news={
          counts.active
            ? `${plural(counts.active, 'person', 'people')} in ${plural(departments.length || 1, 'department')}.`
            : 'Everyone who works with you, and what they do.'
        }
        actions={
          writable && (
            <Button className="h-11" onClick={() => setAdding(true)}>
              <Plus className="size-4" aria-hidden />
              New employee
            </Button>
          )
        }
      />
      {counts.active + counts.left === 0 ? (
        <div className="mt-5">
          <EmptyState
            icon={<UserRound className="size-5" />}
            title="No employees yet"
            text={
              writable
                ? 'Add the people who work with you: their job, department and phone.'
                : 'A manager or an admin adds the team here.'
            }
          />
        </div>
      ) : (
        <>
          <Tools>
            <Pills
              value={f.status}
              onChange={(status) => setFilters({ status })}
              items={[
                { value: 'active', label: 'Working', count: counts.active },
                { value: 'left', label: 'Left', count: counts.left },
              ]}
            />
            {departments.length > 1 && (
              <Pills
                label="Department"
                value={f.department}
                onChange={(department) => setFilters({ department })}
                items={[{ value: '', label: 'All' }, ...departments.map((d) => ({ value: d, label: d }))]}
              />
            )}
            <SearchBox
              value={f.find}
              onChange={(find) => setFilters({ find })}
              label="Search name, job, email or phone"
            />
          </Tools>
          {items.length ? (
            <Records rows={items} cols={COLS} to={(e) => openLink(f, START, e.id)} />
          ) : (
            <NoMatch what="employee" onClear={() => setFilters({ find: '', department: '' })} />
          )}
        </>
      )}
      {adding && <EmployeeForm departments={departments} onClose={() => setAdding(false)} />}
      {opened && (
        <EmployeeForm
          key={opened.id}
          employee={opened}
          departments={departments}
          readOnly={!writable}
          onClose={() => setFilters({ open: '' })}
        />
      )}
    </>
  );
}

function EmployeeForm({
  employee,
  departments,
  readOnly,
  onClose,
}: {
  employee?: Employee;
  departments: string[];
  readOnly?: boolean;
  onClose: () => void;
}) {
  const [v, setV] = useState({
    name: employee?.name ?? '',
    jobTitle: employee?.jobTitle ?? '',
    department: employee?.department ?? '',
    email: employee?.email ?? '',
    phone: employee?.phone ?? '',
    startDate: employee?.startDate ?? '',
    status: employee?.status ?? 'active',
    notes: employee?.notes ?? '',
  });
  const [problem, setProblem] = useState('');
  const set = (patch: Partial<typeof v>) => setV({ ...v, ...patch });
  const save = useApiMutation(
    () =>
      employee
        ? api.patch<Employee>(`/hr/employees/${employee.id}`, v)
        : api.post<Employee>('/hr/employees', v),
    { invalidate: [['hr']], success: (e) => `${e.name} saved`, onSuccess: onClose },
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const checked = employeeSchema.safeParse(v);
    if (!checked.success) return setProblem(checked.error.issues[0]?.message ?? 'Check the form');
    setProblem('');
    save.mutate(undefined);
  };
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={employee ? employee.name : 'New employee'}
      footer={
        readOnly ? (
          <Button variant="secondary" className="h-11" onClick={onClose}>
            Close
          </Button>
        ) : (
          <>
            {problem && (
              <p role="alert" className="mr-auto text-sm text-rose-700">
                {problem}
              </p>
            )}
            <Button variant="secondary" className="h-11" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="employee-form" className="h-11" loading={save.isPending}>
              {employee ? 'Save' : 'Add employee'}
            </Button>
          </>
        )
      }
    >
      <form id="employee-form" onSubmit={submit}>
        <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Name"
            className="sm:col-span-2"
            required
            maxLength={120}
            autoFocus={!employee}
            value={v.name}
            onChange={(name) => set({ name })}
          />
          <TextField
            label="Job"
            placeholder="Tailor"
            maxLength={120}
            value={v.jobTitle}
            onChange={(jobTitle) => set({ jobTitle })}
          />
          <TextField
            label="Department"
            placeholder="Stitching"
            maxLength={80}
            list="hr-departments"
            value={v.department}
            onChange={(department) => set({ department })}
          />
          <datalist id="hr-departments">
            {departments.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
          <TextField
            label="Phone"
            type="tel"
            maxLength={40}
            value={v.phone}
            onChange={(phone) => set({ phone })}
          />
          <TextField label="Email" type="email" value={v.email} onChange={(email) => set({ email })} />
          <TextField
            label="Started on"
            type="date"
            value={v.startDate}
            onChange={(startDate) => set({ startDate })}
          />
          {employee && (
            <SelectField
              label="Works here"
              value={v.status}
              onChange={(status) => set({ status: status as Employee['status'] })}
            >
              <option value="active">Yes</option>
              <option value="left">Left the company</option>
            </SelectField>
          )}
          <AreaField
            label="Good to know"
            className="sm:col-span-2"
            maxLength={2000}
            value={v.notes}
            onChange={(notes) => set({ notes })}
          />
        </fieldset>
      </form>
    </Modal>
  );
}
