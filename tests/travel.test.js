import { it, expect } from 'vitest';
import { TripResource } from '../src/resources/travel.js';

it('accepts day trips and checks the return date', () => {
  const trip = { title:'Delhi', start:'2026-01-02', end:'2026-01-02', itinerary:[], costs:[], checklist:[], bookings:'' };
  expect(TripResource.createSchema.safeParse(trip).success).toBe(true);
  expect(TripResource.updateSchema.safeParse({ ...trip, end:'2026-01-01' }).success).toBe(false);
});
