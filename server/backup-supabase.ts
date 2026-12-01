// Export only the application schema. Credentials stay in the child process
// environment, never in the command line, archive name, or console output.
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { createReadStream, existsSync } from "node:fs";
import { mkdir, rename, stat, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const schema = process.env.DATABASE_SCHEMA || "shelves";
if (!/^[a-z][a-z0-9_]{0,62}$/.test(schema))
  throw new Error("Invalid DATABASE_SCHEMA.");

const projectUrl = process.env.SUPABASE_URL;
const databaseUrl = process.env.SUPABASE_DATABASE_URL;
const caPath = process.env.SUPABASE_CA_CERT;
if (!projectUrl || !databaseUrl || !caPath || !existsSync(caPath))
  throw new Error(
    "Supabase URL, database URI, and CA certificate are required.",
  );
const connectionString = databaseUrl;

let projectRef: string;
let uri: URL;
try {
  projectRef = new URL(projectUrl).hostname.split(".")[0];
  uri = new URL(databaseUrl);
} catch {
  throw new Error("Supabase project or database URL is invalid.");
}
if (
  !["postgres:", "postgresql:"].includes(uri.protocol) ||
  !(
    uri.hostname === `db.${projectRef}.supabase.co` ||
    (uri.hostname.endsWith(".pooler.supabase.com") &&
      decodeURIComponent(uri.username) === `postgres.${projectRef}`)
  )
)
  throw new Error("Database URI does not belong to the configured project.");
if (!uri.password) throw new Error("Database URI has no password.");

const binDirectory =
  process.env.POSTGRES_BIN ||
  (process.platform === "win32"
    ? "C:\\Program Files\\PostgreSQL\\17\\bin"
    : "");
const executable = (name: string) =>
  binDirectory
    ? resolve(binDirectory, name + (process.platform === "win32" ? ".exe" : ""))
    : name;

const password = decodeURIComponent(uri.password);
const username = decodeURIComponent(uri.username);
const hostname = uri.hostname;
const pgEnv: NodeJS.ProcessEnv = {
  ...process.env,
  PGHOST: hostname,
  PGPORT: uri.port || "5432",
  PGUSER: username,
  PGPASSWORD: password,
  PGDATABASE: uri.pathname.slice(1) || "postgres",
  PGSSLMODE: "verify-full",
  PGSSLROOTCERT: resolve(caPath),
  PGCONNECT_TIMEOUT: "10",
};
delete pgEnv.PGSERVICE;

function run(name: string, args: string[], capture = false): Promise<string> {
  return new Promise((fulfill, reject) => {
    const child = spawn(executable(name), args, {
      env: pgEnv,
      stdio: ["ignore", capture ? "pipe" : "ignore", "pipe"],
      windowsHide: true,
    });
    let output = "";
    let diagnostic = "";
    child.stdout?.on("data", (chunk) => {
      output += String(chunk);
    });
    // Keep diagnostics in memory and report only a safe failure category.
    child.stderr?.on("data", (chunk) => {
      diagnostic = (diagnostic + String(chunk)).slice(-4096);
    });
    child.on("error", () => reject(new Error(`${name} could not start.`)));
    child.on("close", (code) =>
      code === 0
        ? fulfill(output)
        : reject(
            new Error(
              `${name} failed with exit code ${code}: ${diagnostic
                .replaceAll(connectionString, "[connection]")
                .replaceAll(password, "[secret]")
                .replaceAll(username, "[user]")
                .replaceAll(hostname, "[host]")
                .replace(/postgres(?:ql)?:\/\/\S+/gi, "[connection]")
                .slice(0, 800)}`,
            ),
          ),
    );
  });
}

const backupDirectory = resolve("data", "backups");
await mkdir(backupDirectory, { recursive: true, mode: 0o700 });
const timestamp = new Date()
  .toISOString()
  .replaceAll(":", "-")
  .replaceAll(".", "-");
const archive = resolve(backupDirectory, `${schema}-${timestamp}.dump`);
const partial = `${archive}.partial`;

try {
  await run("pg_dump", [
    "--format=custom",
    "--no-owner",
    "--no-privileges",
    "--no-password",
    `--schema=${schema}`,
    `--file=${partial}`,
  ]);
  const contents = await run("pg_restore", ["--list", partial], true);
  if (!contents.includes(`TABLE DATA ${schema} users`))
    throw new Error(
      "Backup archive does not include the Shelves accounts table.",
    );
  // Decode the entire archive without writing its private rows to the console.
  await run("pg_restore", [
    "--data-only",
    `--file=${process.platform === "win32" ? "NUL" : "/dev/null"}`,
    partial,
  ]);
  await rename(partial, archive);

  const hash = createHash("sha256");
  for await (const chunk of createReadStream(archive)) hash.update(chunk);
  const size = (await stat(archive)).size;
  const manifest = {
    createdAt: new Date().toISOString(),
    schema,
    bytes: size,
    sha256: hash.digest("hex"),
  };
  await writeFile(`${archive}.json`, JSON.stringify(manifest, null, 2) + "\n", {
    flag: "wx",
  });
  console.log(`Verified ${schema} archive: ${archive}`);
  console.log(`Size: ${size} bytes. SHA-256: ${manifest.sha256}`);
} catch (error) {
  await unlink(partial).catch(() => undefined);
  throw error;
}
