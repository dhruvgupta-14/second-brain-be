import { z } from 'zod';
import { Item } from '../models/item.js';
import { record, title } from './records.js';

export const CollectionResource = record('Collection', {
  title: { type:String, unique:true },
}, z.object({ title }), {
  sort: { title:1 },
  onDelete: (id) => Item.updateMany({ collectionIds:id }, { $pull:{ collectionIds:id } }),
});
export const Collection = CollectionResource.model;
