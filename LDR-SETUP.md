# BOOTH Private Encrypted LDR Guide (Southern Leyte ↔ Cebu)

Your BOOTH app is hardened with **end-to-end encryption (AES-256-GCM)** and **zero public access** on Supabase:

- **Photos & captions are encrypted inside your browser** (`AES-256-GCM` + `PBKDF2-SHA256`, 150,000 rounds) *before* uploading to Supabase.
- **Storage bucket (`booth-strips`) is PRIVATE** (`public = false`) — nobody on the internet can open a photo URL directly.
- **Database table (`public.memories`) blocks all anonymous access** (`revoke all from anon`) and uses owner-only Row Level Security.
- **Live Couple Booth rooms** support a **Room Secret / PIN** (verified via SHA-256 hash — strangers are disconnected automatically and transferred photos are encrypted).

---

## Step 1 — Put BOOTH on Free HTTPS (1 minute)

Camera access on phones and encrypted HTTPS connections require an `https://` address:

1. Go to **https://app.netlify.com/drop** (or **Vercel** / **GitHub Pages**).
2. Drag the `C:\booth` folder onto the page to get your permanent **`https://...`** link.
3. Send that link to your girlfriend in Cebu.

---

## Step 2 — Unlock Your Private Couple Vault

Your `booth-memories` Supabase project is **already configured** in `supabase-config.js` and locked down!

1. Open **Settings → Private Encrypted Cloud Vault** (or click **Sign In** in the top bar).
2. Enter **one shared couple email & strong password** and click **Create Couple Account**.
   - *(If Supabase asks to confirm the email once, open your inbox and click the link.)*
3. Both of you sign in with that same couple account on your phones.
4. Every photo strip you save is automatically encrypted and synced privately to both of your **Our Memories** pages — and **never gets deleted** if you clear browser data!
