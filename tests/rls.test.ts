import { test } from "node:test";
import assert from "node:assert/strict";
import { testDatabase } from "./database.ts";

test(
  "private schema RLS blocks client roles even after accidental grants and a permissive policy",
  { skip: process.env.TEST_DATABASE !== "postgres" },
  async () => {
    const db = await testDatabase();
    try {
      const schema = (await db.get<{ name: string }>(
        "SELECT current_schema() AS name",
      ))!.name;
      assert.match(schema, /^shelves_test_[a-f0-9]{32}$/);
      const tables = await db.all<{
        name: string;
        rls: boolean;
        forced: boolean;
        policy: string;
      }>(
        `SELECT c.relname AS name,c.relrowsecurity AS rls,c.relforcerowsecurity AS forced,p.polname AS policy FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_policy p ON p.polrelid=c.oid AND p.polname='shelves_backend_only' WHERE n.nspname=? AND c.relkind='r'`,
        schema,
      );
      assert.equal(tables.length, 35);
      for (const table of tables) {
        assert(table.rls, table.name);
        assert(table.forced, table.name);
        assert.equal(table.policy, "shelves_backend_only", table.name);
      }
      await db.run(
        "INSERT INTO users(id,email,username,display_name,password_hash) VALUES('rls-fixture','rls@example.test','rls_fixture','RLS fixture','not-a-login')",
      );
      for (const role of [
        "anon",
        "authenticated",
        "service_role",
        "authenticator",
      ]) {
        const privileges = await db.get<{ schema: boolean; table: boolean }>(
          "SELECT has_schema_privilege(?,?,'USAGE') AS schema,has_table_privilege(?,?,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') AS table",
          role,
          schema,
          role,
          `${schema}.users`,
        );
        assert.equal(privileges?.schema, false, role);
        assert.equal(privileges?.table, false, role);
        await assert.rejects(
          db.transaction(async (tx) => {
            await tx.exec(`SET LOCAL ROLE ${role}`);
            await tx.get(`SELECT count(*) FROM "${schema}".users`);
          }),
          { code: "42501" },
        );
      }
      // Only the disposable schema gets accidental grants to prove the restrictive
      // policy still wins. The transaction always rolls these test grants back.
      const rolledBack = new Error("rollback fixture grants");
      for (const role of ["anon", "authenticated"]) {
        await assert.rejects(
          db.transaction(async (tx) => {
            await tx.exec(
              `GRANT USAGE ON SCHEMA "${schema}" TO ${role}; GRANT SELECT,INSERT,UPDATE,DELETE ON "${schema}".users TO ${role}; CREATE POLICY accidental_allow ON "${schema}".users FOR ALL TO ${role} USING(true) WITH CHECK(true); SET LOCAL ROLE ${role};`,
            );
            assert.equal(
              (await tx.get<{ n: number }>(
                `SELECT count(*) AS n FROM "${schema}".users`,
              ))!.n,
              0,
            );
            assert.equal(
              (
                await tx.run(
                  `UPDATE "${schema}".users SET bio='should not happen'`,
                )
              ).changes,
              0,
            );
            assert.equal(
              (await tx.run(`DELETE FROM "${schema}".users`)).changes,
              0,
            );
            throw rolledBack;
          }),
          (e) => e === rolledBack,
        );
        await assert.rejects(
          db.transaction(async (tx) => {
            await tx.exec(
              `GRANT USAGE ON SCHEMA "${schema}" TO ${role}; GRANT INSERT ON "${schema}".users TO ${role}; CREATE POLICY accidental_allow ON "${schema}".users FOR ALL TO ${role} USING(true) WITH CHECK(true); SET LOCAL ROLE ${role};`,
            );
            await tx.run(
              `INSERT INTO "${schema}".users(id,email,username,display_name,password_hash) VALUES('forbidden','forbidden@example.test','forbidden','Forbidden','not-a-login')`,
            );
          }),
          { code: "42501" },
        );
      }
      assert.equal(
        (await db.get<{ n: number }>(
          "SELECT count(*) AS n FROM users WHERE id='rls-fixture'",
        ))!.n,
        1,
      );
    } finally {
      await db.close();
    }
  },
);
