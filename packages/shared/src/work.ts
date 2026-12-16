/**
 * Three simple apps for people and work: Employees (HR), Projects with a task board, and Helpdesk
 * tickets. Each keeps to what a small business uses every day; more comes in their own changes.
 */
import { z } from 'zod';

const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null)
    .nullish();
const optionalDate = z.preprocess((v) => (v === '' ? null : v), z.iso.date('Choose a day').nullish());
const optionalId = z.preprocess((v) => (v === '' ? null : v), z.uuid().nullish());
const optionalEmail = z.preprocess(
  (v) => (typeof v === 'string' && !v.trim() ? null : v),
  z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address')).nullish(),
);

// ---------- Employees ----------

export const EMPLOYEE_STATUSES = ['active', 'left'] as const;

export const employeeSchema = z.object({
  name: text(120).min(1, 'Name is required'),
  jobTitle: optionalText(120),
  department: optionalText(80),
  email: optionalEmail,
  phone: optionalText(40),
  startDate: optionalDate,
  status: z.enum(EMPLOYEE_STATUSES).default('active'),
  notes: optionalText(2000),
});

// ---------- Projects ----------

export const TASK_STAGES = ['todo', 'doing', 'done'] as const;
export type TaskStage = (typeof TASK_STAGES)[number];
export const TASK_STAGE_NAMES: Record<TaskStage, string> = { todo: 'To do', doing: 'Doing', done: 'Done' };

export const projectSchema = z.object({
  name: text(120).min(1, 'Give the project a name'),
  partnerId: optionalId,
  deadline: optionalDate,
  description: optionalText(2000),
  status: z.enum(['active', 'done']).default('active'),
});

export const taskSchema = z.object({
  title: text(200).min(1, 'Say what has to be done'),
  stage: z.enum(TASK_STAGES).default('todo'),
  assigneeId: optionalId,
  dueDate: optionalDate,
});

/** Moving a task on the board: its column and its place in that column. */
export const moveTaskSchema = z.object({ stage: z.enum(TASK_STAGES), position: z.number().int().min(0) });

// ---------- Helpdesk ----------

export const TICKET_STATUSES = ['new', 'open', 'solved'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];
export const TICKET_PRIORITIES = ['low', 'normal', 'urgent'] as const;

export const ticketSchema = z.object({
  subject: text(200).min(1, 'Write what the problem is'),
  description: optionalText(5000),
  partnerId: optionalId,
  priority: z.enum(TICKET_PRIORITIES).default('normal'),
  status: z.enum(TICKET_STATUSES).default('new'),
  assigneeId: optionalId,
});

export type EmployeeInput = z.infer<typeof employeeSchema>;
export type ProjectInput = z.infer<typeof projectSchema>;
export type TaskInput = z.infer<typeof taskSchema>;
export type TicketInput = z.infer<typeof ticketSchema>;
