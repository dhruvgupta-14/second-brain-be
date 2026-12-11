// Buylist: things you want to buy or do (a product, a service, a trip), with a rough price and why.
import { model, Schema } from 'mongoose';
import { baseOptions, calendarDay, ref, text } from './common.js';
import { BUY_KINDS, BUY_STATUSES, PRIORITIES } from './enums.js';

const buyItemSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    kind: { type: String, enum: BUY_KINDS, default: 'PRODUCT' },
    /** Rough estimate before buying. */
    approxPrice: { type: Number, default: null, min: 0 },
    /** What it really cost, recorded when it's bought. */
    actualPrice: { type: Number, default: null, min: 0 },
    why: text,
    url: { type: String, default: null },
    priority: { type: String, enum: PRIORITIES, default: 'MEDIUM' },
    status: { type: String, enum: BUY_STATUSES, default: 'WANT' },
    /** "Buy by" day, optional. */
    targetDate: calendarDay,
    goalId: ref('Goal'),
    lifeAreaId: ref('LifeArea'),
    boughtAt: { type: Date, default: null },
  },
  baseOptions,
);
buyItemSchema.index({ status: 1, kind: 1 });
export const BuyItem = model('BuyItem', buyItemSchema);
