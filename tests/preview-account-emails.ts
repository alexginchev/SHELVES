// Render previews locally with dummy tokens. This command never sends email.
import { mkdirSync, writeFileSync } from "node:fs";
import { accountEmail } from "../server/account-email.ts";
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
