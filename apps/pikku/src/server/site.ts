import { handle } from "@astrojs/cloudflare/handler";

import world from "./index.ts";
import { passOn } from "./pass-on.ts";
import { isWorlds } from "./paths.ts";

export { CreatureAgent } from "./creature-agent.ts";

/**
 * The Worker as it is deployed: the world, and beside it the part of the
 * site that is worked out when it is asked for. Nearly all of the site is
 * plain files, but the docs' assistant and the docs' search are answered by
 * code, which Blume builds and Astro's adapter runs.
 *
 * A build of the site takes this file as the Worker's entry, and so does the
 * site's server in development. There the world is not here but beside it,
 * under Wrangler, and what is the world's is passed on to it: this file must
 * never answer for the world in development, or there would be two. In the
 * tests the world runs alone, from `index.ts`.
 */
export default {
  fetch: async (request, env, context) => {
    if (!isWorlds(new URL(request.url).pathname)) {
      return await handle(request, env, context);
    }

    if (import.meta.env.DEV) {
      return await passOn(request, import.meta.env.PIKKU_WORLD);
    }

    return await world.fetch(request, env);
  },

  // The cron is the world's. In development the world is not here, and
  // looking it over from here would begin a second one.
  scheduled: async (controller, env) => {
    if (!import.meta.env.DEV) {
      await world.scheduled(controller, env);
    }
  },
} satisfies ExportedHandler<Env>;
