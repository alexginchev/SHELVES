// Render previews locally with dummy tokens. This command never sends email.
import { mkdirSync, writeFileSync } from "node:fs";
import { accountEmail } from "../server/account-email.ts";
import { decisionEmail } from "../server/decision-email.ts";
mkdirSync("test-results/emails", { recursive: true });
for (const purpose of ["verify", "reset"] as const) {
  const email = accountEmail(
    purpose,
    "https://shelves.example",
    "a".repeat(64),
  );
  const html = email.html.replace(
    "cid:shelves-logo",
    `data:image/png;base64,${email.attachments[0].content}`,
  );
  writeFileSync(`test-results/emails/${purpose}.html`, html);
  writeFileSync(`test-results/emails/${purpose}.txt`, email.text);
}
console.log(
  "Email previews created in test-results/emails. No messages were sent.",
);
for (const [name, kind, decision, message] of [
  [
    "banned",
    "account",
    "suspend",
    "Your account was banned following a review of repeated harassment in community discussions. You can ask us to review this decision through support.",
  ],
  [
    "restored",
    "account",
    "restore",
    "We reviewed your appeal and restored your account. Thank you for giving us the opportunity to take another look.",
  ],
  [
    "removed",
    "content",
    "removed",
    "Your post included personal contact details belonging to another reader. We removed it to protect their privacy.",
  ],
  [
    "report",
    "report",
    "remove",
    "We reviewed the post you reported and removed it for violating our community rules. Thank you for bringing it to our attention.",
  ],
  [
    "support",
    "support",
    "resolved",
    "Hi Alex,\n\nYour reading list is available again. Sign in and open your profile to find it under Lists.\n\nIf you need anything else, contact us with the reference below. Happy reading!",
  ],
]) {
  const email = decisionEmail(`Shelves ${name}`, message, "SH-2026-0042", {
    kind,
    decision,
  });
  let html = email.html;
  for (const asset of email.attachments)
    html = html.replace(
      `cid:${asset.content_id}`,
      `data:image/png;base64,${asset.content}`,
    );
  writeFileSync(`test-results/emails/${name}.html`, html);
}
