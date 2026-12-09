import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { ensureSingleAdmin } from '../services/authService.js';

async function run() {
  await connectDatabase(env.MONGODB_URI);
  await ensureSingleAdmin({ forceSync: true });
  await mongoose.connection.close();
  console.log(`Administrator account synchronized for username "${env.ADMIN_USERNAME.toLowerCase()}".`);
}

run().catch((err) => {
  console.error('Failed to synchronize administrator credentials:', err.message);
  process.exit(1);
});
