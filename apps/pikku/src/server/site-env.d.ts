/**
 * What the site's build sets on the Worker's code (`site.ts`), which it
 * reads as `import.meta.env`.
 */
interface ImportMetaEnv {
  /** True in the site's development server, and false in a build. */
  readonly DEV: boolean;
  /**
   * Where the world is running in development, such as
   * `http://localhost:8787`. Set in blume.config.ts, and not set in a build.
   */
  readonly PIKKU_WORLD?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
