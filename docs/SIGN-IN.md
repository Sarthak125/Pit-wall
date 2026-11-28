# Sign-in and roles

Optional accounts with settings sync, and the super admin, admin and user roles. Back to the [README](../README.md).

## Sign-in (optional)

Settings, Account lets people sign in so their favourite driver and team, alerts, track map, spoiler-free mode, theme and session reminders are the same on every device. Everything else works without an account, and the OpenF1 token, request limit, system notifications and TV delay always stay on each device. Accounts use [Supabase](https://supabase.com): the app stays a static site, and the Supabase code (about 56 KB compressed) downloads only when someone signs in or is already signed in.

Without a Supabase project configured, the Account card is hidden and the app behaves as before. To turn it on:

1. Create a free project at supabase.com.
2. In the project's SQL editor, run [`supabase/migrations/0001_profiles.sql`](../supabase/migrations/0001_profiles.sql). It makes one `profiles` row per person, turns on row rules so each signed-in person can read and change only their own row, and adds the `delete_my_account` function behind the Delete account button.
3. In Authentication, URL Configuration, set the Site URL to `https://sarthak125.github.io/Pit-wall/` and add the same address (plus `http://localhost:3030/` for local work) to Redirect URLs.
4. Email sign-in links work straight away (Supabase's built-in email sender has a low hourly limit; for real use, add your own SMTP under Authentication, Emails). For Google or GitHub buttons, turn the provider on in Authentication, Providers with that service's OAuth app, then list it in `SUPABASE_PROVIDERS` below.
5. Give the build the project's address and public key. Pit Wall's own project is already written into `.github/workflows/deploy.yml` (the URL and the publishable key, both meant to be public). To use a different project, set repository **Variables** (Settings, Secrets and variables, Actions; not secrets, as they end up in the page anyway) named `SUPABASE_URL` (Project Settings, API, Project URL) and `SUPABASE_ANON_KEY` (the anon or publishable key, never the service_role or secret key); they replace the written-in values. Optionally add `SUPABASE_PROVIDERS` (for example `github,google`). The next deploy shows the Account card.

### Google sign-in

The **Continue with Google** button is on (`SUPABASE_PROVIDERS` defaults to `google` in `.github/workflows/deploy.yml`). It needs a Google OAuth client, set up once:

1. In [Google Cloud](https://console.cloud.google.com), create a project, then open **Google Auth Platform** and click **Get started** (app name, support email, audience **External**, contact email).
2. **Branding**, Authorised domains: the Supabase project's own domain (for example `abcdefgh.supabase.co`; plain `supabase.co` is refused). Optionally `sarthak125.github.io`.
3. **Audience**: while the app is in **Testing**, only the test users listed there (up to 100) can sign in with Google. **Publish app** opens it to everyone; basic email and profile sign-in does not need Google's review.
4. **Clients**, **Create client**: type **Web application**; Authorised JavaScript origin `https://sarthak125.github.io`; Authorised redirect URI `https://<project>.supabase.co/auth/v1/callback`. Leave "Use this client for an AI-powered agent" unticked.
5. In Supabase, **Authentication**, **Sign In / Providers**, **Google**: switch it on and paste the Client ID and Client secret. The secret stays in Supabase only; it never goes in this repository or the app. If it is ever exposed, add a new secret on the client in Google Cloud, update Supabase, then disable and delete the old one.

Google can take from a few minutes to a few hours to apply new client settings. A person who signs in with Google and by email link with the same address gets the same account.

For local work, copy `.env.example` to `.env.local` and fill in the same values.

### Roles: super admin, admins and users

Everyone who signs in is a normal user. On top of that there is exactly one **super admin** and up to **5 admins**, set up by [`supabase/migrations/0002_roles.sql`](../supabase/migrations/0002_roles.sql) (run it after `0001`). The database enforces all of this, not just the app: the public key cannot write roles, only one super admin can exist, a sixth admin is refused, and the super admin account cannot be deleted from the app.

- **Super admin:** sees the Admin page (Settings, Account, Open the Admin page) with every account's email, role, join date and last sign-in, and can make people admins or normal users again.
- **Admins:** see the same list but cannot change roles. Nothing else in the app is admin-only yet.
- **Users:** no Admin page.

To make yourself the super admin: sign in to Pit Wall once so your account exists, then run this in the Supabase SQL editor with your own address (it is deliberately not stored in this repository):

```sql
insert into public.user_roles (user_id, role)
select id, 'super_admin' from auth.users where email = 'you@example.com';
```

After that, make admins from the Admin page. To hand the super admin role to someone else, change the row in the SQL editor.

How syncing works: the first time a device signs in to an account that already has settings, the account's settings win and reminders from both are kept. After that, each change is saved about a second later, and changes from other devices are picked up when the app opens or comes back to the foreground. If two devices change something before either saves, the later save wins. Signing out leaves the settings on the device. Delete account removes the sign-in and the saved row.

Signing in stores the person's email address and these settings with Supabase. If Pit Wall is offered to other people, the privacy wording on the Account card and any privacy notice should be checked by someone qualified for the places it is used; this README is not legal advice.
