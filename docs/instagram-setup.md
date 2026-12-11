# Connecting Instagram (Creator account)

What you get: the agents plan and write posts and put them in an approval queue in your Studio. Nothing is posted until you tap **Approve and post**. No DMs and no comments are sent for you.

Meta changes the names of its screens often, so follow the idea of each step and not the exact words.

## 1. Make the Meta app (about 10 minutes, once)
1. Go to developers.facebook.com and sign in. Create a developer account if asked.
2. **My Apps, Create App.** Pick the option for a business or "other" app. Name it something like "Astaara Studio".
3. In the app, add the **Instagram** product and choose **API setup with Instagram login** (not the Facebook-login one). A Facebook Page is not needed.
4. Add your Instagram Creator account to the app as an Instagram tester or test account, and accept the invite inside Instagram (Settings, Website permissions, Apps and websites).
5. Use **Generate access token** for your account and allow these permissions: `instagram_business_basic` and `instagram_business_content_publish`. Copy the token. It lasts 60 days.

If Meta refuses publishing for a Creator account, change the account to a Business account in Instagram settings (free, one switch) and generate the token again.

## 2. Give the token to the app
In Vercel, Project, Settings, Environment Variables, add:
- `IG_ACCESS_TOKEN`: the token from step 5. Never paste it into a chat.
- `IG_AGENT_KEY`: a long random string of 32 or more characters you make up. The agents use this one. It can only add and edit drafts, never post.
- Optional: `IG_DAILY_POSTS` (default 3, the most posts the app will publish in a day).

Redeploy. Open **Studio**: the **Instagram queue** box should say "Connected as @yourhandle". Press **Renew token** about every 50 days (the token must be at least a day old).

## 3. Give the agents their key
In the Claude environment settings, add `IG_AGENT_KEY` (the same value) and `ASTAARA_URL` (`https://www.astaaraastro.store`), and allow the host `www.astaaraastro.store` in the network settings.

Then ask in Claude, for example: "Plan next week's posts with the ig skills and add them to the queue." The agents write each post and add it with `node tools/ig-queue.mjs add ...`. You review it in the Studio.

## 4. Media
Instagram fetches the picture or video from a **public https link**, so the finished file has to be hosted somewhere (for example your own storage or a CDN). Paste the link into the draft before approving.
- Images: JPEG.
- Reels and stories: vertical 9:16 video, MP4 (H.264 video, AAC audio).
- Carousels: 2 to 10 images or videos.
A video can take a minute to process. The draft then shows "Instagram is processing": press **Check Instagram**.

## What the app protects you from
- Only your Approve button posts. The agents' key cannot.
- Captions are checked against Astaara's rules (no guarantees, no "real astrologers", no fear words, no dashes). A warning needs your explicit "post anyway". Too-long captions and leftover `{{placeholders}}` cannot be posted.
- At most 3 posts a day by default, to keep the account safe.
- Pressing Approve twice posts once.
- The token stays in the server's settings and is never shown or logged.
