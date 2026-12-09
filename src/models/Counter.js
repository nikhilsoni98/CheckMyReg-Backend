import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 1000 },
});

export const Counter = mongoose.model('Counter', counterSchema);

export async function getNextRecordSequence() {
  const doc = await Counter.findByIdAndUpdate(
    'recordId',
    { $inc: { seq: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  // Start at REC-1001 if newly initialized
  if (doc.seq < 1001) {
    const fixed = await Counter.findByIdAndUpdate(
      'recordId',
      { $set: { seq: 1001 } },
      { new: true }
    );
    return `REC-${fixed.seq}`;
  }
  return `REC-${doc.seq}`;
}
