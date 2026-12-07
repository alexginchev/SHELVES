import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../server/app.ts";
import { testDatabase } from "./database.ts";

test("account identifiers reject Unicode and lookalikes while names and passwords remain multilingual", async () => {
  const db = await testDatabase(),
    server = createApp(db).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const call = (path: string, data: object) =>
    fetch(`http://127.0.0.1:${address.port}/api/auth/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Shelves-Request": "1" },
      body: JSON.stringify(data),
    });
  const account = {
    username: "reader_123",
    email: "reader@example.test",
    displayName: "Алекс 読者",
    password: "дълга-парола-読書-123",
  };
  try {
    for (const username of [
      "rеader",
      "réader",
      "ｒeader",
      "read\u200ber",
      "rεader",
    ]) {
      assert.equal(
        (await call("register", { ...account, username })).status,
        400,
      );
      const rejected = await call("login", {
        username,
        password: account.password,
      });
      assert.equal(rejected.status, 400);
      assert.match((await rejected.json()).error, /English/);
    }
    for (const email of [
      "rеader@example.test",
      "reader@exаmple.test",
      "reader@éxample.test",
      "read\u200ber@example.test",
      "ｒeader@example.test",
    ]) {
      assert.equal((await call("register", { ...account, email })).status, 400);
      assert.equal(
        (await call("login", { email, password: account.password })).status,
        400,
      );
      for (const route of ["forgot-password", "resend-verification"])
        assert.equal((await call(route, { email })).status, 400);
    }
    assert.equal(
      Number(
        (await db.get<{ n: number }>("SELECT count(*) AS n FROM users"))!.n,
      ),
      0,
    );
    const created = await call("register", {
      ...account,
      email: "Reader@EXAMPLE.TEST",
      username: "Reader_123",
    });
    assert.equal(created.status, 201);
    const { user } = await created.json();
    assert.equal(user.displayName, account.displayName);
    const row = await db.get<{ email: string; username: string }>(
      "SELECT email,username FROM users WHERE id=?",
      user.id,
    );
    assert.deepEqual(
      { ...row },
      { email: account.email, username: account.username },
    );
    assert.equal(
      (
        await call("login", {
          email: account.email,
          password: account.password,
        })
      ).status,
      200,
    );
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.close();
  }
});
