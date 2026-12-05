# Taking Astaara live

> **Deploying on Vercel?** Follow [VERCEL.md](VERCEL.md) for hosting. The domain, Razorpay and launch-checklist steps below apply to both.

There are about 6 steps, and most people finish in one evening. All you need is a GitHub account, a card or UPI to pay for hosting, and your PAN and bank details for Razorpay.

## 1. Host the app on Render (recommended, about $7–8/month)

Render runs Node apps without any server admin, gives you free HTTPS, and has a Singapore region close to India.

1. Sign up at render.com with your GitHub account.
2. Go to **New → Blueprint** and pick the `aiastrology` repository. Render reads `render.yaml` and creates:
   - a **Starter** web service in Singapore (always on, so there is no cold start for your users),
   - a 5 GB **persistent disk** at `/var/data` for your manifesting audio, posts and Astaara Pass records,
   - a random `SESSION_SECRET`.
3. Render then asks for the secret values:
   | Key | Where to get it |
   |---|---|
   | `ADMIN_PASSWORD` | Make one up. You type it into `/#studio` to post manifesting audio. |
   | `ANTHROPIC_API_KEY` | console.anthropic.com → API keys. Add credit and set a monthly spend limit. |
   | `VAPID_SUBJECT` | `mailto:` plus your support email. iPhones won't deliver Astaara's notes without a real contact. |
   | `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Step 3. Leave them blank at first; the app runs fully unlocked until they are set. |
4. Click **Apply**. In about 2 minutes you have a live URL at `https://astaara.onrender.com`.

> The disk is essential. Without it, every redeploy wipes your uploads and everyone's passes. Do not use Render's Free plan: it sleeps when idle and cannot attach a disk.

**Alternatives:** Railway (deploys from the `Dockerfile`; add a Volume mounted at `/data`), Fly.io (`fly launch` uses the Dockerfile; create a volume for `/data`), or any ₹400–₹800/month VPS (Hostinger, DigitalOcean Bangalore) running `docker run -p 80:3000 -v astaara:/data --env-file .env astaara`, with Caddy in front for HTTPS.

## 2. Your own domain (₹500–₹900 a year)

1. Buy `astaara.in` (or similar) from GoDaddy, Hostinger or Cloudflare Registrar.
2. In Render, open **Settings → Custom Domains → Add**, then copy the CNAME it shows into your registrar's DNS. HTTPS turns on automatically within minutes.
3. Use an email on that domain, such as `support@astaara.in`. Zoho Mail's free plan works. Razorpay and your customers both trust it more than a Gmail address.

## 3. Razorpay: collect ₹599

1. Sign up at razorpay.com as an **Individual / Sole proprietor**. You will need your PAN, a bank account, and your website URL.
2. Before you submit the website for review, open `https://your-domain/legal.html` and replace every `[bracketed]` placeholder with your real name, address, email and phone number. Razorpay's reviewers look for Terms, Privacy, Refund and Contact pages. The app already links all four from the footer and the paywall.
3. Under the business category, choose *Services → Others / Online services* and describe it as "Astrology content and wellness audio subscription". Some reviewers ask for clarification on astrology apps, so say plainly that it is digital content for entertainment and reflection.
4. While your account is under review (usually 2–5 working days), test with the **Test Mode** keys:
   - Put `rzp_test_…` and its secret in Render.
   - Open the app; the **Astaara Pass** badge appears.
   - Pay with UPI ID `success@razorpay`, or with card `4111 1111 1111 1111`, any future date and any CVV.
   - Check that you see "Welcome to Astaara Pass", that the tarot unlocks fully, and that the Kundli shows your dasha.
5. Once you are activated, switch to **Live Mode** in Razorpay, generate live keys, swap them in Render and redeploy. Do one real ₹599 purchase yourself to check the live flow; you can refund your own test from the Razorpay dashboard.

**How the pass works:** this is a one-time payment, not a subscription, so there is no e-mandate, RBI AFA paperwork or failed-renewal churn. When someone pays:
- The server verifies Razorpay's signature.
- It stores the pass in `passes.json` on the disk.
- It gives the phone a signed token.

On a new phone, the user taps **Restore** and enters their email and the `pay_…` ID from their Razorpay receipt. Buying again before the pass ends adds 30 days on top of the time left.

Settings: `PASS_PRICE_PAISE=59900` and `PASS_DAYS=30` (for a ₹149 weekly pass, use `14900` and `7`). Set `PAYWALL=off` to unlock everything, for example for a launch week.

## 4. Before you announce it

- [ ] Post at least 6–10 manifesting audio in `/#studio` and mark the best half **Premium**. Free users need something good to taste first.
- [ ] Set an Anthropic monthly spend limit (console → Limits) so a viral day can't surprise you.
- [ ] Add your GSTIN to Razorpay once your turnover nears ₹20 lakh/year. Below that you don't need GST registration for services within India.
- [ ] Open the site on your own phone and tap **Add to Home Screen**. It installs like an app, with the icon and full screen.
- [ ] On your own phone: add Astaara to the Home Screen, open it from there, tap **Yes, send me love notes**, and check that the "Hi! It's Astaara 💫" welcome arrives. On iPhone this needs iOS 16.4 or newer.
- [ ] Check `https://your-domain/api/health`. It should show `{"ok":true}`.

## 5. Backups

Everything is in the disk folder. Once a week, use Render's shell (or `scp` on a VPS) to download `passes.json`, `manifesting audio.json` and `uploads/`. When you pass a few thousand users, move audio to Cloudflare R2 and passes to Postgres. The code keeps all storage in `lib/store.js` and `lib/payments.js`, which makes that swap straightforward.

## 6. Running costs at a glance

| Item | Monthly |
|---|---|
| Render Starter + 5 GB disk | about $8.25 (₹700) |
| Domain | about ₹60 |
| Razorpay | about 2% + 18% GST on the fee, so about ₹14 per ₹599 sale |
| Claude API | Depends on use. See the AI costs section in the README. |
