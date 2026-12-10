# Branded Supabase Auth emails

The "Reset password", "Invite", "Confirm signup", "Magic link" and "Change email" emails are sent by
Supabase Auth, so their look is set in the Supabase dashboard (not in this repo's code). These files are
ready-made, Loop-branded versions with the logo.

## Install (once)
Supabase Dashboard → **Authentication → Emails → Templates**. For each row below, open the template,
set the **Subject**, and paste the whole HTML file into **Message body**, then Save.

| Dashboard template | File | Subject |
| --- | --- | --- |
| Reset password | `reset-password.html` | Reset your Loop password |
| Invite user | `invite.html` | You've been invited to Loop |
| Confirm signup | `confirm-signup.html` | Confirm your email |
| Magic link | `magic-link.html` | Your Loop sign-in link |
| Change email address | `change-email.html` | Confirm your new email |

The logo is loaded from `https://loop.kdsquares.com/brand/loop-email-logo.png`, so it appears once the
frontend containing that file is deployed.

## Recommended
- **Custom SMTP** (Authentication → Emails → SMTP Settings), e.g. Resend's SMTP with a verified sender
  domain. Supabase's built-in sender is rate-limited and often lands in spam.
- **Site URL / Redirect URLs** (Authentication → URL Configuration) should be `https://loop.kdsquares.com`.

Regenerate these files by editing `artifacts/api-server/src/lib/emailLayout.ts` if the design changes.
