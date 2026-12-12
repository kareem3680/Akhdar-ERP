import { compact } from '../../../common/utils/compact.js';
import type { JournalEntry } from './journal-entry.entity.js';

/**
 * The legacy `sanitizeJournalEntry` shape, with the totals of its lines. Each line's
 * account is its id, or `{ _id, name, code }` where the read populated it (`type` too on
 * the single read).
 */
export function toJournalEntryResponse(entry: JournalEntry, detail = false) {
  const lines = [...(entry.lines ?? [])].sort(
    (a, b) => a.position - b.position,
  );
  return compact({
    id: entry.id,
    journalId: entry.journal
      ? compact({
          _id: entry.journal.id,
          name: entry.journal.name,
          journalType: entry.journal.journalType,
        })
      : entry.journalId,
    lines: lines.map((line) =>
      compact({
        accountId: line.account
          ? compact({
              _id: line.account.id,
              name: line.account.name,
              code: line.account.code,
              type: detail ? line.account.type : undefined,
            })
          : line.accountId,
        description: line.description,
        debit: line.debit,
        credit: line.credit,
      }),
    ),
    date: entry.date,
    reference: entry.reference,
    notes: entry.notes,
    status: entry.status,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    totalDebit: lines.reduce((sum, line) => sum + line.debit, 0),
    totalCredit: lines.reduce((sum, line) => sum + line.credit, 0),
  });
}
