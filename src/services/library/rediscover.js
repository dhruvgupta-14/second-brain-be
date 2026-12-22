import { Item } from '../../models/item.js';
import { trusted } from '../../lib/filters.js';
import { addDays, parseDay } from '../../utils/dates.js';
import { serialize } from '../../utils/serialize.js';

// Seed a small deterministic sample by calendar day. Only keep three rows in memory.
export async function pickThree(rows, today) {
  let state = parseDay(today).getTime() / 86400000 + 1;
  const picks = [];
  let count = 0;
  for await (const row of rows) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    count++;
    const i = count <= 3 ? count - 1 : Math.floor((state / 4294967296) * count);
    if (i < 3) picks[i] = row;
  }
  return picks;
}

export async function dailyPicks(today) {
  const rows = Item.find({ deletedAt:null, createdAt:trusted({ $lt:parseDay(addDays(today,-7)) }) })
    .select('title category').sort({ _id:1 }).lean().cursor();
  return serialize(await pickThree(rows, today));
}
