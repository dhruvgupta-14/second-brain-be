import mongoose from 'mongoose';
import { env } from './env.js';

mongoose.set('strictQuery', true);
// NoSQL-injection guard: any query value shaped like { $ne: … } that reaches a filter is
// neutralised. Inputs are already Zod-validated; this is a second wall. Our own operators
// are marked safe with trusted() from lib/filters.js.
mongoose.set('sanitizeFilter', true);

export async function connectDb() {
  await mongoose.connect(env.mongoUrl, { serverSelectionTimeoutMS: 8000 });
}

export const disconnectDb = () => mongoose.disconnect();
