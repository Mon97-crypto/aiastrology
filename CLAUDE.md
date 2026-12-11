# Astaara

## Instagram skills
The ig-* skills in `.claude/skills/` write for Instagram. Before using any of them, read `.claude/instagram/voice.md` (Astaara's brand voice and what is off limits) and treat it as the user's voice file; if `~/.claude/instagram/voice.md` is missing, copy it there. Nothing is posted, commented or sent without the user's explicit yes in the same conversation.

## Posting to Instagram (queue only)
Posting is not done from chat. When the user asks you to plan or write posts, write them with the ig-* skills, show them, and once the user says yes put them in the approval queue with `node tools/ig-queue.mjs add ...` (see the top of that file; it needs `IG_AGENT_KEY`). The queue key can only add and edit drafts. The owner approves and posts from the Studio. Never ask for, paste or handle an Instagram token or password, never try to post another way, and never DM or comment on the user's behalf: the account is managed for planning and posting only.
