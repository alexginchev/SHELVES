import { readFileSync } from "node:fs";

type Context = { kind: string; decision: string };
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const assets = new Map<string, string>();
function attachment(name: string) {
  if (!assets.has(name))
    assets.set(
      name,
      readFileSync(
        new URL(
          `../public/branding/${name === "email-logo" ? name : `mail/${name}`}.png`,
          import.meta.url,
        ),
      ).toString("base64"),
    );
  return {
    filename: `${name}.png`,
    content: assets.get(name)!,
    content_type: "image/png",
    content_id: `shelves-${name}`,
  };
}

export function decisionEmail(
  subject: string,
  message: string,
  reference: string,
  context: Context = { kind: "support", decision: "" },
) {
  const motif =
    context.kind === "account"
      ? context.decision === "suspend"
        ? "banned"
        : "restored"
      : context.kind === "content" ||
          (context.kind === "report" && context.decision === "removed")
        ? "removed"
        : context.kind === "report"
          ? "report"
          : "support";
  const design = {
    banned: {
      label: "ACCOUNT NOTICE",
      title: "Your account has been banned.",
      detail:
        "The reason for this decision is below. If you believe we made a mistake, you can ask for another review.",
      caption: "A note about your account",
      action: "Request another review",
      color: "#91432d",
    },
    restored: {
      label: "ACCOUNT RESTORED",
      title: "Your next chapter awaits.",
      detail:
        "Your Shelves account has been restored. You can sign in again and return to your reading life.",
      caption: "A note from our team",
      action: "Return to Shelves",
      color: "#365242",
    },
    removed: {
      label: "CONTENT REVIEW",
      title: "Your content was removed.",
      detail:
        "We have reviewed your content. Read the decision below, and contact us if you would like another review.",
      caption: "About this decision",
      action: "Request another review",
      color: "#91432d",
    },
    report: {
      label: "COMMUNITY REVIEW",
      title: "Your report has been reviewed.",
      detail:
        "Thank you for taking the time to look out for the Shelves community. Our response is below.",
      caption: "The review decision",
      action: "Contact support",
      color: "#365242",
    },
    support: {
      label: "FROM THE SUPPORT DESK",
      title: "A reply, just for you.",
      detail:
        "Our team has responded to your support request. You can read their message below.",
      caption: "A note from our team",
      action: "Continue with support",
      color: "#365242",
    },
  }[motif];
  const url =
    motif === "restored"
      ? "https://shelves.world"
      : "https://shelves.world/#support";
  const status =
    context.kind === "support"
      ? { resolved: "Resolved", closed: "Closed", open: "Open" }[
          context.decision
        ] || "Reply received"
      : motif === "report"
        ? {
            dismiss: "Dismissed",
            remove: "Content removed",
            resolve: "Resolved",
          }[context.decision] || "Reviewed"
        : {
            banned: "Banned",
            restored: "Restored",
            removed: "Removed",
            support: "Reply received",
          }[motif] || "Reviewed";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${escape(subject)}</title>
<style>@media only screen and (max-width:620px){.outer{padding:20px 12px!important}.content{padding:28px 24px!important}.heading{font-size:32px!important}.action{display:block!important;text-align:center!important}}</style></head>
<body style="margin:0;padding:0;background:#eeece6;color:#293d32;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escape(subject)} — ${escape(status)}. Read the message from Shelves.</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#eeece6"><tr><td class="outer" align="center" style="padding:48px 20px">
<!--[if mso]><table role="presentation" width="580"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#faf8f3" style="max-width:580px;border:1px solid #d5d9cd">
<tr><td class="content" style="padding:28px 40px"><a href="https://shelves.world"><img src="cid:shelves-email-logo" alt="Shelves" width="154" height="42" style="display:block;border:0"></a></td></tr>
<tr><td><img src="cid:shelves-${motif}" alt="" width="580" style="display:block;width:100%;max-width:580px;height:auto;border:0"></td></tr>
<tr><td class="content" style="padding:36px 40px 40px">
<p style="margin:0 0 16px;font-size:11px;font-weight:bold;letter-spacing:2px;color:${design.color}">${design.label}</p>
<h1 class="heading" style="margin:0 0 20px;font-family:Georgia,'Times New Roman',serif;font-size:40px;font-weight:normal;line-height:1.12;letter-spacing:-1px">${design.title}</h1>
<p style="margin:0 0 28px;color:#526155;font-size:15px;line-height:1.75">${design.detail}</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed"><tr><td style="padding:22px 24px;background:#f0ede3;border-left:3px solid ${design.color}">
<p style="margin:0 0 12px;color:${design.color};font-size:11px;font-weight:bold;letter-spacing:1px;text-transform:uppercase">${design.caption}</p>
<p style="margin:0;font-size:15px;line-height:1.8;color:#354238;overflow-wrap:anywhere;word-break:break-word">${escape(message).replace(/\n/g, "<br>")}</p></td></tr></table>
<p style="margin:18px 0 28px;font-size:12px;line-height:1.6;color:#596457">Status: <strong>${status}</strong></p>
<table role="presentation" cellspacing="0" cellpadding="0" width="100%"><tr><td style="padding:0 0 28px"><a class="action" href="${url}" style="display:inline-block;background:${design.color};border:16px solid ${design.color};color:#ffffff;font-size:14px;font-weight:bold;text-decoration:none">${design.action} &rarr;</a></td></tr></table>
<p style="margin:0;padding-top:22px;border-top:1px solid #d5d9cd;font-size:12px;line-height:1.8;color:#596457;overflow-wrap:anywhere;word-break:break-word">Reference: ${escape(reference)}<br>To follow up, <a href="https://shelves.world/#support" style="color:${design.color}">contact support</a> and include this reference.</p>
</td></tr></table>
<p style="margin:24px 12px 0;font-size:12px;line-height:1.8;color:#596457">Shelves · Community care<br>Your reading life, all in one place.</p>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
  return {
    subject,
    html,
    text: `${subject}\n\n${design.title}\n\n${design.detail}\n\n${message}\n\nStatus: ${status}\nReference: ${reference}\n\n${design.action}: ${url}\n\nTo follow up, contact https://shelves.world/#support and include this reference.\n\nShelves · Community care`,
    attachments: [attachment("email-logo"), attachment(motif)],
  };
}
