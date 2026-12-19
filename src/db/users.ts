import { db, isDatabaseAvailable, markDatabaseUnavailable } from './index.ts';
import { users } from './schema.ts';

interface InMemoryUser {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  role: string;
  createdAt: Date;
}

const memoryUsers = new Map<string, InMemoryUser>();
let memoryUserSeq = 1;

function upsertMemoryUser(uid: string, email: string, displayName?: string): InMemoryUser {
  const existing = memoryUsers.get(uid);
  if (existing) {
    existing.email = email;
    if (displayName) existing.displayName = displayName;
    return existing;
  }
  const created: InMemoryUser = {
    id: memoryUserSeq++,
    uid,
    email,
    displayName: displayName || null,
    role: 'customer',
    createdAt: new Date(),
  };
  memoryUsers.set(uid, created);
  return created;
}

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  if (!isDatabaseAvailable()) {
    return upsertMemoryUser(uid, email, displayName);
  }
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          ...(displayName ? { displayName } : {}),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    markDatabaseUnavailable(error);
    return upsertMemoryUser(uid, email, displayName);
  }
}

export async function getUsers() {
  if (!isDatabaseAvailable()) {
    return Array.from(memoryUsers.values());
  }
  try {
    return await db.select().from(users);
  } catch (error) {
    markDatabaseUnavailable(error);
    return Array.from(memoryUsers.values());
  }
}
