/** Typecheck fallback. Metro uses load.web.ts in the browser and load.native.ts on iOS and Android. */
export { openBundledDatabase, type LoadProgress } from "./load.web";
