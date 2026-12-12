import express from "express";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { createApp } from "./app.ts";
import { openRuntimeDatabase } from "./runtime-db.ts";
import { validateProductionConfig } from "./hosting-config.ts";
import { startMonthlyEditor } from "./monthly-editions.ts";
import {
  publishCuratedIssue,
  type CuratedIssue,
} from "./publish-reading-edit.ts";
import decemberIssue from "./editorial/2026-12.json" with { type: "json" };
if (!existsSync("dist/index.html"))
  throw new Error("Run npm run build before npm start.");
validateProductionConfig();
const db = await openRuntimeDatabase();
try {
  await publishCuratedIssue(db, decemberIssue as CuratedIssue);
} catch (error) {
  await db.close();
  throw error;
}
const app = createApp(db);
const stopEditor = startMonthlyEditor(db);
app.use(express.static(resolve("dist")));
// Every client route is a URL fragment under /. Unknown server paths, including
// encoded hidden filenames, must remain 404 rather than returning the SPA shell.
app.get("/{*path}", (_req, res) => res.status(404).end());
const server = app.listen(
  Number(process.env.PORT || 3000),
  process.env.HOST || "127.0.0.1",
  () => console.log(`Shelves ready on port ${process.env.PORT || 3000}`),
);
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  setTimeout(() => process.exit(1), 20000).unref();
  server.close(async () => {
    try {
      await stopEditor();
      await db.close();
      process.exit(0);
    } catch {
      console.error("Database shutdown failed.");
      process.exit(1);
    }
  });
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
