import { openRuntimeDatabase } from "./runtime-db.ts";
import { refreshMonthlyEditions } from "./monthly-editions.ts";
const db = await openRuntimeDatabase();
try {
  const report = await refreshMonthlyEditions(db);
  console.log(report);
  if (report.some((item) => item.status === "retry-later"))
    process.exitCode = 1;
} finally {
  await db.close();
}
