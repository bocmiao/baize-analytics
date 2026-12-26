import { loadConfig } from '../server/config.js';
import { BaizeDatabase } from '../server/db/database.js';
import { AuthService } from '../server/services/auth.js';
import { seedDemoSite } from '../server/db/seed.js';
import { hashPassword } from '../server/utils/crypto.js';

const config = loadConfig();
const db = new BaizeDatabase(config.dbPath);
const auth = new AuthService(db, config);

const seedUser = process.env.BAIZE_SEED_USER || 'testadmin';
const seedPassword = process.env.BAIZE_SEED_PASSWORD || 'testadmin';

let adminId: string;
if (auth.isSetupRequired()) {
  const { user } = await auth.setupFirstAdmin({
    name: seedUser,
    email: seedUser,
    password: seedPassword,
  });
  adminId = user.id;
  console.log(`[seed] Created default admin: ${seedUser}`);
} else {
  const existing = db.get<{ id: string }>('SELECT id FROM users ORDER BY created_at ASC LIMIT 1');
  if (!existing) throw new Error('No user found');
  adminId = existing.id;
  if (process.env.BAIZE_RESET_ADMIN === '1') {
    const pwdHash = await hashPassword(seedPassword);
    db.run(
      'UPDATE users SET email = ?, name = ?, password_hash = ? WHERE id = ?',
      seedUser,
      seedUser,
      pwdHash,
      adminId,
    );
    console.log(`[seed] Reset default admin credentials to: ${seedUser}`);
  }
}

const existingDemo = db.get<{ id: string }>("SELECT id FROM sites WHERE domain = 'demo.baize.dev'");
if (existingDemo) {
  console.log(`[seed] Demo site already exists: ${existingDemo.id}`);
} else {
  const result = seedDemoSite(db, adminId);
  console.log(`[seed] Created demo site ${result.siteId} with ${result.eventsCreated} realistic events`);
}

db.close();
