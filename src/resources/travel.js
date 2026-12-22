import { z } from 'zod';
import { day, shortText } from '../validators/common.js';
import { amountPaise, notes, record, title } from './records.js';


export const TripResource = record('Trip', {
  title: String, notes: String, start:String, end:String, bookings:String, itinerary:[{ _id:false, date:String, title:String }],
  checklist:[{ _id:false, title:String, done:Boolean }], costs:[{ _id:false, title:String, amountPaise:Number, date:String }],
}, z.object({
  title, notes, start:day, end:day, bookings:shortText(5000),
  itinerary:z.array(z.object({ title, date:day })).max(500),
  checklist:z.array(z.object({ title, done:z.boolean() })).max(500),
  costs:z.array(z.object({ title, amountPaise, date:day })).max(500),
}).refine((r) => r.start <= r.end, 'Return date is before departure.'), { sort:{ start:-1 } });
export const Trip = TripResource.model;
