---
"pikku": patch
---

Running your own: on your machine, `bun run dev` now serves Pikku at `https://pikku.localhost`, a name given by [portless](https://portless.sh), where it was `http://localhost:4321`.

portless is installed with everything else. Its proxy asks for your password as it starts, to listen on port 443, and the first time to have your machine trust its certificate. `PORTLESS=0 bun run dev` does without it, at the old address. An option for Blume, such as `--port`, now goes to `bun run --cwd apps/pikku dev:app`.
