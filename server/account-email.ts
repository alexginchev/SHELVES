import { readFileSync } from "node:fs";

export type AccountEmailPurpose = "verify" | "reset";
const logo = readFileSync(
  new URL("../public/branding/email-logo.png", import.meta.url),
).toString("base64");
const escapeHTML = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ]!,
  );

/** Transactional email: inline styles, table layout, local CID logo, and text fallback. */
export function accountEmail(
  purpose: AccountEmailPurpose,
  origin: string,
  token: string,
) {
  const parsed = new URL(origin);
  if (
    !["http:", "https:"].includes(parsed.protocol) ||
    parsed.origin !== origin ||
    !/^[a-f0-9]{64}$/.test(token)
  )
    throw new Error("Invalid account email link.");
  const verify = purpose === "verify";
  const title = verify
    ? "Your shelf is waiting."
    : "Back to your reading life.";
  const subject = verify
    ? "Verify your Shelves email"
    : "Reset your Shelves password";
  const action = verify ? "Verify my email" : "Reset my password";
  const intro = verify
    ? "One small step before your next great read. Confirm your email address to make yourself at home on Shelves."
    : "Forgot your password? It happens. Choose a new one and pick up right where you left off.";
  const expiry = verify ? "24 hours" : "30 minutes";
  const preheader = verify
    ? "Confirm your email and start your next chapter on Shelves."
    : "A secure link to reset your password. Your books are right where you left them.";
  const note = verify
    ? "If you didn’t create a Shelves account, you can safely ignore this email."
    : "If you didn’t request a password reset, you can safely ignore this email. Your password will stay the same.";
  const url = `${origin}/#auth/${purpose}?token=${token}`,
    link = escapeHTML(url);
  const text = `${subject}\n\n${title}\n\n${intro}\n\n${action}:\n${url}\n\nThis link expires in ${expiry} and can be used once.\n\n${note}\n\nYour reading life, all in one place.\nShelves\n${origin}`;
  const html = `<!doctype html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${subject}</title>
<style>@media only screen and (max-width:620px){.email-outer{padding:20px 12px!important}.email-content{padding:28px 24px!important}.email-heading{font-size:32px!important}.email-button-table{width:100%!important}.email-button{display:block!important;text-align:center!important}}</style></head>
<body style="margin:0;padding:0;background-color:#eeece6;color:#242b28;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${preheader}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#eeece6"><tr><td class="email-outer" align="center" style="padding:48px 20px;">
<!--[if mso]><table role="presentation" width="580" cellspacing="0" cellpadding="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#faf8f3" style="max-width:580px;background-color:#faf8f3;border:1px solid #dcded5;border-radius:12px;">
<tr><td class="email-content" style="padding:32px 40px 28px;border-bottom:1px solid #dcded5;"><a href="${escapeHTML(origin)}" style="text-decoration:none;"><img src="cid:shelves-logo" alt="Shelves" width="154" height="42" style="display:block;border:0;width:154px;height:42px;color:#702f1c;font-size:26px;font-weight:bold;"></a></td></tr>
<tr><td class="email-content" style="padding:40px 40px 36px;">
<h1 class="email-heading" style="margin:0 0 20px;font-size:38px;line-height:1.12;letter-spacing:-1px;font-weight:700;color:#242b28;">${title}</h1>
<p style="margin:0 0 28px;font-size:16px;line-height:1.7;color:#505e58;">${intro}</p>
<table class="email-button-table" role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="#a34522" style="background-color:#a34522;border-radius:6px;">
<!--[if mso]><v:roundrect href="${link}" style="height:52px;v-text-anchor:middle;width:232px;" arcsize="12%" strokecolor="#a34522" fillcolor="#a34522"><w:anchorlock/><center style="color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;">${action}</center></v:roundrect><![endif]-->
<!--[if !mso]><!--><a class="email-button" href="${link}" style="display:inline-block;padding:17px 28px;font-size:15px;line-height:18px;font-weight:700;color:#ffffff;background-color:#a34522;border:1px solid #a34522;border-radius:6px;text-decoration:none;">${action}</a><!--<![endif]-->
</td></tr></table>
<p style="margin:16px 0 30px;font-size:13px;line-height:1.6;color:#5f6962;">One-use link &middot; Expires in ${expiry}</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td style="padding:22px 0 0;border-top:1px solid #dcded5;">
<p style="margin:0 0 10px;font-size:13px;line-height:1.7;color:#5f6962;">Button not working? Copy this link into your browser:</p>
<p style="margin:0;font-size:12px;line-height:1.7;word-break:break-all;overflow-wrap:anywhere;"><a href="${link}" style="color:#874020;text-decoration:underline;word-break:break-all;">${link}</a></p>
</td></tr></table>
<p style="margin:26px 0 0;font-size:13px;line-height:1.7;color:#5f6962;">${note}</p>
</td></tr></table>
<p style="margin:24px 12px 0;font-size:12px;line-height:1.7;color:#56605a;">Your reading life, all in one place.<br><a href="${escapeHTML(origin)}" style="color:#56605a;text-decoration:none;font-weight:bold;">Shelves</a></p>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
  return {
    subject,
    html,
    text,
    attachments: [
      {
        filename: "shelves-logo.png",
        content: logo,
        content_type: "image/png",
        content_id: "shelves-logo",
      },
    ],
  };
}
