# Putting Astaara on Google Play and the App Store

**Start with Google Play.** It is quick, cheap and keeps your website as the single source of truth. Every website update goes live in the app instantly, without a new release.

**The Apple App Store is a bigger project.** Apple rejects apps that are just a website in a wrapper, and it requires Apple's own in-app purchase for the pass. Until you have real traction, iPhone users should install Astaara from Safari (Share → Add to Home Screen). They already get the full-screen app, the icon and Astaara's notifications on iOS 16.4 and later.

> Payment rules change often (both companies have Indian court and CCI cases open as of late 2026). Re-check the official policy pages before you submit.

## What both stores need from you first

- [ ] The site live on your own domain with HTTPS (see `DEPLOY.md`).
- [ ] `/legal.html` filled in with your real name, address, email and phone. Both stores ask for the privacy-policy URL: `https://your-domain/legal.html#privacy`.
- [ ] A support email on your domain.
- [ ] Store artwork:
  - the 512×512 icon (already made at `public/icons/icon-512.png`),
  - a 1024×500 feature graphic,
  - 4–8 phone screenshots: Today, tarot, Match, Kundli and a manifesting track.

## Google Play: about 1–3 weeks, mostly waiting

The app is a **Trusted Web Activity (TWA)**: a small Android app that opens your site full-screen in Chrome, with no browser bar. Push notifications work, and so does Add-to-Home-Screen-style install from the Play Store.

### 1. Create a developer account ($25 once)
- Go to play.google.com/console.
- **Personal account:** new personal accounts must run a **closed test with at least 12 testers for 14 days** before going to production (check the current number in the Console). Ask your first fans for their Gmail addresses.
- **Organisation account:** needs a free D-U-N-S number for your business, and skips the tester rule.

### 2. Build the app (about 30 minutes)

**Option A, no install:** go to pwabuilder.com, enter your URL, choose **Android → Generate Package** and set:
- Package ID: `in.astaara.app` (or your domain reversed). This can never be changed later.
- Start URL: `/?src=play`. This tells Astaara it is inside the Play Store app, so it hides the Razorpay checkout (see Payments below).
- Notification delegation: **on**.
- Signing key: **new**. Download it and back up the `.keystore` file and its passwords in two safe places. If you lose it, you cannot update the app.

**Option B, command line:**
```bash
npm i -g @bubblewrap/cli
```
```bash
bubblewrap init --manifest https://your-domain/manifest.webmanifest
```
```bash
bubblewrap build
```
Answer `init` with the same values as Option A. `build` produces `app-release-bundle.aab`.

### 3. Prove the app and website belong together
1. In Play Console, create the app and upload the `.aab` to **Testing → Closed testing**.
2. Open **Setup → App integrity → App signing**. Copy the **SHA-256** of the *App signing key*. If you used your own upload key, copy that one too.
3. In Render, set:
   - `ANDROID_PACKAGE` = `in.astaara.app`
   - `ANDROID_CERT_SHA256` = the fingerprint(s), comma-separated
4. Check that `https://your-domain/.well-known/assetlinks.json` shows them. Astaara serves this file automatically. If it is wrong, the app shows a browser address bar at the top.

### 4. Store listing and forms
- **Category:** Lifestyle. **Tags:** astrology, horoscope, meditation.
- **Target audience: 18+.** This keeps you out of the stricter kids' policies.
- **Content rating questionnaire:** no violence, no gambling, user-generated content: no.
- **Data safety form.** Match it to your privacy policy:
  - Collected: name, approximate location (city), email and purchase history (only for pass holders), app interactions (anonymous analytics), and a device or other ID (the push token).
  - Not shared with third parties. Encrypted in transit. Users can request deletion by email.
- **Wording:** avoid medical or guaranteed-result claims in the listing and in manifesting audio titles ("cures", "guaranteed", "100% results"). Play rejects misleading health claims.

### 5. Test, then launch
1. Add your 12+ testers. Make sure they actually open the app over 14 days.
2. Apply for production.
3. Review usually takes a few days.
4. From then on, every website deploy updates the app. You only upload a new `.aab` if you change the app wrapper itself.

### Payments on Google Play
Google requires **Google Play Billing** for digital goods sold *inside* a Play app. In India you may also offer your own payment system next to it ("user choice billing"); Google still charges a service fee that is a few points lower on those payments. Developers are challenging this in the Supreme Court, with a hearing in November 2026 ([MediaNama](https://www.medianama.com/2026/11/223-google-play-billing-case-supreme-court/)).

**How Astaara handles it now.** Inside the Play app, the checkout and the price are hidden. Members who bought the pass on your website tap any 🔒 and **unlock it with their email and payment ID**. The app never tells people to buy elsewhere, because steering is also against the rules. Free features, tarot, Match and notifications all work.

**To sell the pass inside the Play app later,** add Google Play Billing through the Digital Goods API, which TWAs support. Google's fee is about 15% for most small developers. Ask me when you're ready.

## Apple App Store: plan it after Play
**Why it is harder:**
- **Guideline 4.2 (Minimum Functionality).** Apple regularly rejects web wrappers that feel "not sufficiently different from a mobile browsing experience". You need clearly native features. For Astaara that means a home-screen **widget** (today's card and score), **native push**, haptics and offline manifesting audio downloads.
- **In-app purchase (Guideline 3.1.1).** The pass must be sold through Apple's in-app purchase inside the iOS app. Razorpay links are not allowed. India has no exception yet; the CCI case against Apple is still pending ([Business Standard](https://www.business-standard.com/technology/tech-news/apple-vs-cci-india-s-probe-app-store-changes-126060400690_1.html)). Join Apple's Small Business Program to pay 15% instead of 30%.
- **Costs:** the Apple Developer Program is $99 a year. You also need a Mac with Xcode, or a cloud Mac build service such as Codemagic.

**When you're ready (my suggestion: at around 10k+ users):**
1. Wrap the site with **Capacitor**. I can scaffold this.
2. Add a widget, native push and StoreKit in-app purchase for the Astaara Pass.
3. Open the app with `?src=ios`, so the website checkout stays hidden, just like the Play build.
4. Submit through App Store Connect with screenshots, privacy "nutrition labels" and review notes that list the native features.

## Launch checklist
- [ ] Play closed test running with 12+ testers.
- [ ] `assetlinks.json` correct (no address bar in the app).
- [ ] Data safety form matches `/legal.html#privacy`.
- [ ] Play listing links use `?utm_source=playstore`, so the Studio dashboard shows Play installs separately.
- [ ] iPhone users: an "Add to Home Screen" guide on your Instagram highlights.
