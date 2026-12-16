# Knife · Spoon · Fork

The daily log of what order the cutlery containers are in at the cleaning station.
It's a static site (plain HTML/CSS/JS, no build step) and stores its data in a free Supabase database.

```
index.html   page
style.css    pixel "milkshake bar" theme
app.js       everything else: entry, storage, charts, stats, save reactions
config.js    Supabase URL + key (empty = demo mode, data stays in your browser)
favicon.svg
supabase/migrations/20261211000000_init.sql   run once in Supabase
```

To try it locally, open `index.html` in a browser. It starts in demo mode.

## 1. Database (Supabase, free)

1. Create a project at https://supabase.com (free tier). Pick an EU region.
2. Go to **SQL Editor → New query**, paste `supabase/migrations/20261211000000_init.sql` and click **Run**.
   *Or* go to **Project Settings → Integrations → GitHub**, connect this repo, set the Supabase directory
   to `supabase`, and turn on deploying to production from `main`. Supabase then applies the files in
   `supabase/migrations/` automatically on every push.
3. Go to **Project Settings → API** and copy:
   - **Project URL** into `supabaseUrl` in `config.js`
   - the **publishable** key (`sb_publishable_…`, or the legacy `anon` key) into `supabaseKey`

The publishable key is meant to be public. Access is controlled by the row-level-security
policies in the schema: anyone with the site can read entries and add, change or delete them.
There are no logins, because it's an office joke. Every change is also written to a private
`entries_log` table, which only you can see in the dashboard. If someone messes with the data,
you can undo it from there.

Free Supabase projects **pause after 7 days without any requests**, for example over Christmas.
If that happens, click **Restore** in the dashboard. No data is lost.

## 2. Hosting on knifespoonfork.dk

### Option A: one.com web space (simplest, since the domain is already there)
1. In the one.com control panel, open **File Manager** (or connect with SFTP; the details are under *SFTP/SSH*).
2. Upload `index.html`, `style.css`, `app.js`, `config.js` and `favicon.svg` to the web root (`/www` or `/public_html`).
3. Turn on SSL / "Always HTTPS" in the control panel if it isn't on already.

### Option B: GitHub Pages
1. Push this folder to a GitHub repo. Under **Settings → Pages**, deploy from the `main` branch, root folder.
2. In the same Pages settings, set the custom domain to `knifespoonfork.dk`. This creates a `CNAME` file. Then tick **Enforce HTTPS**.
3. In the one.com DNS settings for the domain, remove the existing A/AAAA records for `@` and add:
   - `A @ 185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - `CNAME www <your-github-username>.github.io`

## Using it
- Drag each utensil into its container, left to right as you see them at the station.
  You can also tap a utensil to put it in the next empty container. Tap a container to empty it.
  Choose **MIXED** if there's no clean order.
- Use ◀ ▶ (or tap a day in the history) to fill in past workdays (weekends are skipped: no food, no cutlery). Each day can be logged once;
  after that it's locked, and **CORRECT A MISTAKE** unlocks it for a fix.
- Keyboard: `F` `K` `S` place utensils, `M` = mixed, `Backspace` = undo, `Enter` = save, `←` `→` change day.

## Guessing game
- Join with a name and a 4-digit PIN. The browser remembers you; on another device, use the same name and PIN.
- Guess today's order until **11:30** (Copenhagen time), or the next workday's any time. You can change your guess until the cutoff.
- Guesses stay hidden until 11:30 (or until the day is logged). Only exact matches score.
- Evangeline plays too, with the same formula as the fortune-teller panel.
- The rules live in `supabase/migrations/20261216100000_guesses.sql`. Run it **before** uploading the new page.
  Forgotten PIN: reset it in the SQL Editor (the score is kept):
  `update players set pin_hash = extensions.crypt('1234', extensions.gen_salt('bf')), fails = 0, locked_until = null where lower(name) = 'bo';`
