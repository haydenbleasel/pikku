---
"pikku": patch
---

The repository is now a Turborepo, and Pikku has moved into `apps/pikku`. Nothing about how Pikku behaves has changed.

If you run a Pikku of your own, move your `.dev.vars` and `.env.live` into `apps/pikku`, and your saved world with them, which is the `.wrangler` folder. Commands are still run from the top of the repository, except Wrangler's, which are now run from `apps/pikku`.
