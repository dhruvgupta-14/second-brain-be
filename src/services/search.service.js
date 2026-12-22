// Global search (the `/` shortcut): up to 5 hits per kind, newest first, with a snippet
// around the match when it isn't in the title. `href` is the client route to open.
import { textFilter } from '../lib/filters.js';
import { Goal, Habit, Task } from '../models/action.js';
import { LifeArea } from '../models/area.js';
import { BuyItem } from '../models/buy.js';
import { Expense } from '../models/expense.js';
import { FoodEntry } from '../models/food.js';
import { Item } from '../models/item.js';
import { JournalEntry } from '../models/journal.js';
import { SleepSession } from '../models/sleep.js';
import { Term } from '../models/term.js';
import { WatchEntry } from '../models/watch.js';
import { Decision } from '../resources/decisions.js';
import { Countdown } from '../resources/countdowns.js';
import { Reminder } from '../routes/reminders.js';
import { snippet } from '../utils/text.js';
import { cleanPreview } from './library/instagram.js';

const sources = [
  { kind: 'decision', model: Decision, fields: ['title', 'reasoning', 'alternatives', 'outcome'],
    title: (d) => d.title, body: (d) => [d.reasoning, d.alternatives, d.outcome].join(' '), href: (d) => '/decisions?edit=' + d._id },
  { kind: 'countdown', model: Countdown, fields: ['title', 'kind', 'notes'],
    title: (d) => d.title, body: (d) => d.notes, href: (d) => '/countdowns?edit=' + d._id },
  { kind: 'reminder', model: Reminder, fields: ['title'], title: (d) => d.title,
    href: (d) => d.source ? '/' + d.source.replace('/', '?edit=') : (d.medicine ? '/medicines' : '/reminders') + '?edit=' + d._id },
  {
    kind: 'area',
    model: LifeArea,
    fields: ['name', 'description', 'currentState', 'desiredState'],
    title: (d) => d.name,
    body: (d) => `${d.currentState}\n${d.desiredState}`,
    href: (d) => `/areas/${d._id}`,
  },
  {
    kind: 'goal',
    model: Goal,
    fields: ['title', 'description', 'notes', 'whyItMatters'],
    title: (d) => d.title,
    body: (d) => `${d.description}\n${d.whyItMatters}\n${d.notes}`,
    href: (d) => `/goals/${d._id}`,
  },
  { kind: 'task', model: Task, fields: ['title', 'description'], title: (d) => d.title, body: (d) => d.description, href: (d) => `/tasks?edit=${d._id}` },
  { kind: 'habit', model: Habit, fields: ['name', 'description'], title: (d) => d.name, body: (d) => d.description, href: (d) => `/habits?edit=${d._id}` },
  { kind: 'buy', model: BuyItem, fields: ['title', 'why'], title: (d) => d.title, body: (d) => d.why, href: (d) => `/buylist?edit=${d._id}` },
  {
    kind: 'journal',
    model: JournalEntry,
    fields: ['title', 'body', 'tags', 'mood'],
    title: (d) => d.title || `Journal, ${d.date}`,
    body: (d) => d.body,
    href: (d) => `/journal/${d._id}`,
  },
  {
    kind: 'item',
    model: Item,
    base: { deletedAt: null },
    fields: ['title', 'description', 'content', 'tags', 'author', 'siteName', 'url'],
    title: (d) => d.title,
    body: (d) => [d.description, d.content].filter(Boolean).join('\n'),
    href: (d) => `/library?item=${d._id}`,
  },
  {
    kind: 'term', model: Term, fields: ['term', 'definition', 'example', 'source', 'tags'],
    title: (d) => d.term,
    body: (d) => [d.definition, d.example, d.source, ...d.tags].filter(Boolean).join('\n'),
    href: (d) => `/terms?edit=${d._id}`,
  },
  {
    kind: 'sleep', model: SleepSession, fields: ['label', 'sleepDate'],
    title: (d) => `${d.label || 'Sleep'} · ${d.sleepDate}`,
    href: (d) => `/sleep?date=${d.sleepDate}&edit=${d._id}`,
  },
  {
    kind: 'watch', model: WatchEntry, fields: ['title', 'notes'],
    title: (d) => d.title, body: (d) => d.notes,
    href: (d) => `/watchlist?status=${d.status}&edit=${d._id}`,
  },
  {
    kind: 'expense', model: Expense, fields: ['purpose', 'category'],
    title: (d) => `${d.purpose} · ${d.date}`, body: (d) => d.category,
    href: (d) => `/expenses?month=${d.date.slice(0, 7)}&edit=${d._id}`,
  },
  {
    kind: 'food', model: FoodEntry, fields: ['food', 'meal', 'notes'],
    title: (d) => `${d.meal} · ${d.date} · ${d.food}`, body: (d) => d.notes,
    href: (d) => `/food?date=${d.date}&edit=${d._id}`,
  },
];

const PER_KIND = 5;

/** Returns [{ kind, id, title, snippet, href }]. */
export async function search(q) {
  const groups = await Promise.all(
    sources.map(async (s) => {
      const filter = s.base ? { $and: [s.base, textFilter(q, s.fields)] } : textFilter(q, s.fields);
      const docs = await s.model.find(filter).sort({ updatedAt: -1 }).limit(PER_KIND).lean();
      return docs.map((doc) => {
        const d = s.model === Item ? cleanPreview(doc) : doc;
        const title = s.title(d);
        const body = s.body?.(d) ?? '';
        const inTitle = title.toLowerCase().includes(q.toLowerCase());
        return { kind: s.kind, id: String(d._id), title, snippet: !inTitle && body ? snippet(body, q) : null, href: s.href(d) };
      });
    }),
  );
  return groups.flat();
}
