import { test } from "node:test";
import assert from "node:assert/strict";
import { accountEmail } from "../server/account-email.ts";

test("account emails carry matching secure actions in HTML and text and an embedded PNG logo", () => {
  const token = "a".repeat(64);
  for (const purpose of ["verify", "reset"] as const) {
    const email = accountEmail(purpose, "https://shelves.example", token);
    const link = `https://shelves.example/#auth/${purpose}?token=${token}`;
    assert(email.text.includes(link));
    const actions = [...email.html.matchAll(/href="([^"]+)"/g)].map(
      (match) => match[1],
    );
    assert(
      actions.filter((url) => url === link).length >= 2,
      "action and copyable link point at the same token",
    );
    assert(
      actions.every((url) => url === link || url === "https://shelves.example"),
      "all links stay on the configured origin",
    );
    assert.match(email.html, /src="cid:shelves-logo"/);
    assert.match(email.html, /alt="Shelves"/);
    assert.match(email.html, /<html lang="en"/);
    assert(!/<script|<form|<input/i.test(email.html));
    assert(
      !/src="https?:/i.test(email.html),
      "logo does not make an external request",
    );
    assert(
      email.html.includes(purpose === "verify" ? "24 hours" : "30 minutes"),
    );
    assert(
      email.text.includes(purpose === "verify" ? "24 hours" : "30 minutes"),
    );
    assert.equal(email.attachments.length, 1);
    assert.equal(email.attachments[0].content_id, "shelves-logo");
    assert.equal(email.attachments[0].content_type, "image/png");
    const logo = Buffer.from(email.attachments[0].content, "base64");
    assert.equal(logo.subarray(1, 4).toString(), "PNG");
    assert(logo.length < 50000, "embedded brand asset stays small");
  }
  for (const origin of [
    "javascript:alert(1)",
    "https://shelves.example/unsafe",
    'https://shelves.example/\" onclick=\"alert(1)',
  ])
    assert.throws(() => accountEmail("verify", origin, token));
  assert.throws(() =>
    accountEmail(
      "reset",
      "https://shelves.example",
      '\"><script>alert(1)</script>',
    ),
  );
});
