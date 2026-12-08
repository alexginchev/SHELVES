import type { Store } from "./store.ts";

// Bound once to the existing owner by migration, never by profile input.
export async function isAdmin(db: Store, id: string): Promise<boolean> {
  return !!(await db.get(
    "SELECT user_id FROM admin_owner WHERE slot=1 AND user_id=?",
    id,
  ));
}
