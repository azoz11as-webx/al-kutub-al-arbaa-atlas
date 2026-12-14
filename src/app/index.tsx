import { Redirect } from "expo-router";

/** The atlas-only repository opens straight on the map. */
export default function Index() {
  return <Redirect href="/atlas" />;
}
