import type { Journal } from './journal.entity.js';

/** The legacy `sanitizeJournal` shape. */
export const toJournalResponse = (journal: Journal) => ({
  id: journal.id,
  name: journal.name,
  journalType: journal.journalType,
  code: journal.code,
  createdAt: journal.createdAt,
  updatedAt: journal.updatedAt,
});
