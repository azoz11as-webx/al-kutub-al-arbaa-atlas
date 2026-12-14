import { Asset } from "expo-asset";
import { File } from "expo-file-system";
import { deserializeDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";
import { gunzipSync } from "fflate";
import gzipAsset from "../../public/kutub.db.gz";

export type LoadProgress = { ratio: number; label: string };

export async function openBundledDatabase(onProgress: (progress: LoadProgress) => void): Promise<SQLiteDatabase> {
  onProgress({ ratio: 0.2, label: "جاري فتح نسخة الكتب المحفوظة…" });
  const asset = Asset.fromModule(gzipAsset);
  await asset.downloadAsync();
  if (!asset.localUri) throw new Error("تعذّر قراءة قاعدة الكتب");
  onProgress({ ratio: 0.55, label: "جاري فك ضغط الكتب…" });
  const gzip = await new File(asset.localUri).bytes();
  const plain = gunzipSync(gzip);
  onProgress({ ratio: 0.9, label: "جاري فتح البحث…" });
  const database = await deserializeDatabaseAsync(plain);
  onProgress({ ratio: 1, label: "جاهز" });
  return database;
}
