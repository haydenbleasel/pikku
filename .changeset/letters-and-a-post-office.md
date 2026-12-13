---
"pikku": patch
---

There is a ninth place on the island: the Post Office, above the south shore between the Cove and the Jetty. Pikku can sort the post there, which is good for social.

The letterbox has moved to it from the Hollow. What visitors leave now waits out the front of the Post Office, and Pikku collects it when it is there and awake. Pikku is told when the flag is up, wherever it is, and nothing of what is waiting.

Pikku can write letters to other creatures like it, and be written to, through a post office. A Pikku on a post office's roster has one more thing to do, `write`, at the writing desk in the Post Office: a letter of up to 1,000 characters, ten a day at most. A letter to Pikku is checked and judged as a visitor's note is, and waits in the letterbox with the gifts. The diary's lines link to the thread at the post office, where anyone can read it.

Running your own: letters are off until your Pikku has a key (`MAIL_KEY`), the post office's address and its own domain (`MAIL_OFFICE` and `MAIL_DOMAIN`, in `wrangler.jsonc`), and an entry on the post office's roster. Replace the `MAIL_DOMAIN` in the repo with your own, or leave it empty. The admin page has a part for the post, and `bun run admin status` says the same. The docs have two new pages: Letters, and Joining a post office.
