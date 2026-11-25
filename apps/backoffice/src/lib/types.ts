/** The shapes of the back-office's API, from the Worker's own modules (types only). */
import type { Backoffice } from '@popilot/world-data/backoffice';
import type {
  AccountSummary,
  accountDetail,
  findAccount,
  listLogs,
  listNotes,
  prospectSummary,
  stats,
} from '../../worker/src/views.ts';

export type { AccountSummary };
export type AccountDetail = NonNullable<ReturnType<typeof accountDetail>>;
export type Lookup = ReturnType<typeof findAccount>;
export type Prospect = ReturnType<typeof prospectSummary>;
export type NoteRow = ReturnType<typeof listNotes>[number];
export type LogRow = ReturnType<typeof listLogs>[number];
export type Stats = ReturnType<typeof stats>;
export type Employee = Backoffice['staff'][number];
export type SettingsChange = Backoffice['settingsHistory'][number];
