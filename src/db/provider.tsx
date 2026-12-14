import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { SQLiteDatabase } from "expo-sqlite";
import { Txt } from "../components/ui";
import { useTheme } from "../theme/theme";
import { openBundledDatabase, type LoadProgress } from "./load";
import { ensureRegistry, installPack, removePack, restoreInstalled, STORE_SUPPORTED } from "./store";
import { isCoreBook } from "../lib/books";

export type BookStore = {
  supported: boolean;
  /** books outside the Four Books that are installed on this device */
  installed: ReadonlySet<string>;
  /** download ratio (0..1) of books being installed */
  busy: Readonly<Record<string, number>>;
  errors: Readonly<Record<string, string>>;
  /** bumps on every install or removal so screens re-run their queries */
  revision: number;
  has: (bookId: string) => boolean;
  install: (bookId: string) => Promise<void>;
  remove: (bookId: string) => Promise<void>;
};

const StoreContext = createContext<BookStore | null>(null);

export function useBookStore(): BookStore {
  const store = useContext(StoreContext);
  if (!store) throw new Error("متجر الكتب لم يُهيّأ بعد");
  return store;
}

function StoreProvider({ db, initial, queue, children }: { db: SQLiteDatabase; initial: string[]; queue: string[]; children: ReactNode }) {
  const [installed, setInstalled] = useState<Set<string>>(() => new Set(initial));
  const [busy, setBusy] = useState<Record<string, number>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [revision, setRevision] = useState(0);
  // installs and removals touch the same connection: run them one after another
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const serial = useCallback(<T,>(job: () => Promise<T>): Promise<T> => {
    const next = chain.current.then(job, job);
    chain.current = next.catch(() => undefined);
    return next;
  }, []);

  const install = useCallback(
    (bookId: string) => {
      setBusy((b) => ({ ...b, [bookId]: 0 }));
      setErrors(({ [bookId]: _drop, ...rest }) => rest);
      return serial(() => installPack(db, bookId, (r) => setBusy((b) => ({ ...b, [bookId]: r }))))
        .then(() => {
          setInstalled((s) => new Set(s).add(bookId));
          setRevision((r) => r + 1);
        })
        .catch((e: unknown) => setErrors((x) => ({ ...x, [bookId]: e instanceof Error ? e.message : "تعذّر التنزيل" })))
        .finally(() => setBusy(({ [bookId]: _drop, ...rest }) => rest));
    },
    [db, serial],
  );

  const remove = useCallback(
    (bookId: string) =>
      serial(() => removePack(db, bookId)).then(() => {
        setInstalled((s) => {
          const n = new Set(s);
          n.delete(bookId);
          return n;
        });
        setRevision((r) => r + 1);
      }),
    [db, serial],
  );

  // books to fetch without asking: the ones a reader of the combined v32 database already had, and installed books whose pack changed
  useEffect(() => {
    if (!queue.length) {
      void ensureRegistry();
      return;
    }
    void (async () => {
      for (const id of queue) await install(id);
      await ensureRegistry();
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const value = useMemo<BookStore>(
    () => ({
      supported: STORE_SUPPORTED,
      installed,
      busy,
      errors,
      revision,
      has: (bookId: string) => isCoreBook(bookId) || installed.has(bookId),
      install,
      remove,
    }),
    [installed, busy, errors, revision, install, remove],
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

const DatabaseContext = createContext<SQLiteDatabase | null>(null);

export function useAppDb(): SQLiteDatabase {
  const db = useContext(DatabaseContext);
  if (!db) throw new Error("قاعدة البيانات لم تُفتح بعد");
  return db;
}

export function DatabaseGate({ children }: { children: ReactNode }) {
  const { palette, font } = useTheme();
  const [db, setDb] = useState<SQLiteDatabase | null>(null);
  const [store, setStore] = useState<{ initial: string[]; queue: string[] }>({ initial: [], queue: [] });
  const [progress, setProgress] = useState<LoadProgress>({ ratio: 0, label: "جاري التحضير…" });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    openBundledDatabase((next) => {
      if (!cancelled) setProgress(next);
    })
      .then(async (opened) => {
        const state = await restoreInstalled(opened, (label) => {
          if (!cancelled) setProgress({ ratio: 1, label });
        }).catch(() => ({ installed: [] as string[], pendingLegacy: [] as string[], stale: [] as string[] }));
        if (cancelled) return;
        setStore({ initial: state.installed, queue: [...state.stale, ...state.pendingLegacy.filter((id) => !state.stale.includes(id))] });
        setDb(opened);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "تعذّر فتح الكتب");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!db) {
    return (
      <View style={[styles.boot, { backgroundColor: palette.bg }]}>
        <Txt variant="hadith" weight="bold" size={font(30)} color={palette.header}>
          الكتب الأربعة
        </Txt>
        <Txt size={font(15)} color={palette.muted}>
          {error ?? progress.label}
        </Txt>
        <View style={[styles.track, { backgroundColor: palette.line }]}>
          <View style={[styles.bar, { width: `${Math.round(progress.ratio * 100)}%`, backgroundColor: palette.accent }]} />
        </View>
        {error ? (
          <Txt size={font(13)} color={palette.danger}>
            أعد فتح الصفحة. إن كان هذا أول استخدام فانتظر اكتمال التنزيل.
          </Txt>
        ) : null}
      </View>
    );
  }

  return (
    <DatabaseContext.Provider value={db}>
      <StoreProvider db={db} initial={store.initial} queue={store.queue}>
        {children}
      </StoreProvider>
    </DatabaseContext.Provider>
  );
}

const styles = StyleSheet.create({
  boot: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  track: { width: 220, height: 8, borderRadius: 99, overflow: "hidden" },
  bar: { height: "100%" },
});
