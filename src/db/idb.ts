/** Typecheck fallback. Metro uses idb.web.ts in the browser and idb.native.ts on iOS and Android. */
export { idbGet, idbSet } from "./load.web";
