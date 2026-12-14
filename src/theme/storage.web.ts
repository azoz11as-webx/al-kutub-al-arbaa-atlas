/** Web: settings live in localStorage. The SQLite kv-store needs OPFS, which Safari may refuse. */
const Storage = {
  async getItem(key: string): Promise<string | null> {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // ignore
    }
  },
};
export default Storage;
