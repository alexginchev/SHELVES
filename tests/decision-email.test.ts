import { test } from "node:test";
import assert from "node:assert/strict";
import { decisionEmail } from "../server/decision-email.ts";

test("decision emails distinguish reporter outcomes from author removal and escape private text", () => {
  for (const [kind, decision, motif] of [
    ["account", "suspend", "banned"],
    ["account", "restore", "restored"],
    ["content", "removed", "removed"],
    ["report", "removed", "removed"],
    ["report", "remove", "report"],
    ["report", "dismiss", "report"],
    ["support", "resolved", "support"],
  ]) {
    const email = decisionEmail(
      "<subject>",
      "<script>private</script>\nSecond line",
      "<ref>",
      { kind, decision },
    );
    assert(email.html.includes(`cid:shelves-${motif}`));
    assert(!email.html.includes("<script>"));
    assert(email.html.includes("&lt;ref&gt;"));
    assert(email.text.includes("<script>private</script>\nSecond line"));
    assert(email.html.includes("https://shelves.world/#support"));
    assert.equal(email.attachments.length, 2);
    for (const asset of email.attachments) {
      const png = Buffer.from(asset.content, "base64");
      assert.equal(png.subarray(1, 4).toString(), "PNG");
      assert(png.length < 50000);
    }
  }
});
