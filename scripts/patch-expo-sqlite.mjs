// expo-sqlite's web worker always opens an OPFS-backed persistent VFS before any
// database call. OPFS (navigator.storage.getDirectory) fails on some Safari / WebKit
// setups (private mode, iOS quirks), which made even in-memory databases unusable.
// This app only needs the in-memory VFS, so make the persistent VFS optional.
import fs from "node:fs";
const file = "node_modules/expo-sqlite/web/worker.ts";
let src = fs.readFileSync(file, "utf8");
// Second patch (KUTUB_ATTACH): a serialized database whose bytes start with the header
// "KUTUBATTACH1" + schema-length byte + schema + uint32 LE target database id is not opened as
// its own connection: it is deserialized into an attached schema of the target connection, so
// the app can copy an installed book pack into the main in-memory database with plain SQL.
const ATTACH_FROM = `  if (serializedData) {
    pointer = await deserializeDatabase(sqlite3, serializedData);
  } else {`;
const ATTACH_TO = `  if (serializedData) {
    // KUTUB_ATTACH
    const magic = 'KUTUBATTACH1';
    let isAttach = serializedData.length > 17;
    for (let i = 0; isAttach && i < magic.length; i++) if (serializedData[i] !== magic.charCodeAt(i)) isAttach = false;
    if (isAttach) {
      const len = serializedData[12]!;
      const schema = String.fromCharCode(...serializedData.subarray(13, 13 + len));
      if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error('KUTUB attach: bad schema name');
      const view = new DataView(serializedData.buffer, serializedData.byteOffset + 13 + len, 4);
      const target = databaseIdMap.get(view.getUint32(0, true));
      if (!target) throw new Error('KUTUB attach: target database not found');
      await sqlite3.exec(target.pointer, \`ATTACH DATABASE ':memory:' AS \${schema}\`);
      kutubDeserialize(target.pointer, schema, serializedData.subarray(13 + len + 4));
      pointer = await sqlite3.open_v2(':memory:', SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE, VFS_NAME_MEMORY);
    } else {
      pointer = await deserializeDatabase(sqlite3, serializedData);
    }
  } else {`;
// Third patch (KUTUB_DESER): wa-sqlite's sqlite3.deserialize passes its two sqlite3_int64 sizes as single
// numbers, but this build legalizes i64 into (lo, hi) pairs (8 wasm arguments). The sizes and flags arrive
// shifted: reads work, but the first write corrupts the database. Call the export with the right arguments.
const DESER_FROM = `  await sqlite3.deserialize(pointer, 'main', serializedData);
  return pointer;
}`;
const DESER_TO = `  kutubDeserialize(pointer, 'main', serializedData);
  return pointer;
}

// KUTUB_DESER
function kutubDeserialize(pointer: DatabasePointer, schema: string, data: Uint8Array): void {
  const m = _wasmModule as any;
  const size = data.byteLength;
  const buf = m._sqlite3_malloc(size);
  if (!buf) throw new Error('out of memory');
  m.HEAPU8.subarray(buf, buf + size).set(data);
  const name = new TextEncoder().encode(schema + '\\0');
  const sp = m._sqlite3_malloc(name.length);
  m.HEAPU8.set(name, sp);
  // SQLITE_DESERIALIZE_FREEONCLOSE | SQLITE_DESERIALIZE_RESIZEABLE
  const rc = m._sqlite3_deserialize.length === 8
    ? m._sqlite3_deserialize(pointer, sp, buf, size, 0, size, 0, 3)
    : m._sqlite3_deserialize(pointer, sp, buf, BigInt(size), BigInt(size), 3);
  m._sqlite3_free(sp);
  if (rc !== 0) throw new Error('sqlite3_deserialize failed: ' + rc);
}`;
if (!src.includes("KUTUB_DESER")) {
  if (!src.includes(DESER_FROM)) throw new Error("expected deserializeDatabase body not found in worker.ts");
  src = src.replace(DESER_FROM, DESER_TO);
  fs.writeFileSync(file, src);
  console.log("patched expo-sqlite worker (deserialize)");
}
if (!src.includes("KUTUB_ATTACH")) {
  if (!src.includes(ATTACH_FROM)) throw new Error("expected openDatabase block not found in worker.ts");
  src = src.replace(ATTACH_FROM, ATTACH_TO);
  fs.writeFileSync(file, src);
  console.log("patched expo-sqlite worker (attach)");
}
if (src.includes("KUTUB_PATCH")) {
  console.log("expo-sqlite already patched");
  process.exit(0);
}
const from = `  if (_vfs == null) {
    const vfs = await AccessHandlePoolVFS.create(VFS_NAME_PERSISTENT, module);
    if (vfs == null) {
      throw new Error('Failed to initialize AccessHandlePoolVFS');
    }
    _vfs = vfs;
    sqlite3.vfs_register(_vfs, true);
  }`;
const to = `  // KUTUB_PATCH: the persistent OPFS VFS is optional. Without it only :memory: databases work.
  let persistentOk = _vfs != null;
  if (_vfs == null) {
    try {
      const vfs = await AccessHandlePoolVFS.create(VFS_NAME_PERSISTENT, module);
      if (vfs == null) throw new Error('Failed to initialize AccessHandlePoolVFS');
      _vfs = vfs;
      sqlite3.vfs_register(_vfs, true);
      persistentOk = true;
    } catch (e) {
      console.warn('Persistent OPFS storage unavailable, using in-memory databases only:', e);
    }
  }`;
if (!src.includes(from)) throw new Error("expected block not found in worker.ts");
src = src.replace(from, to);
src = src.replace(
  `sqlite3.vfs_register(_vfsMemory, false);`,
  `sqlite3.vfs_register(_vfsMemory, !persistentOk);`,
);
src = src.replace(
  `return { sqlite3, vfs: _vfs, vfsMemory: _vfsMemory };`,
  `return { sqlite3, vfs: _vfs as AccessHandlePoolVFS, vfsMemory: _vfsMemory };`,
);
fs.writeFileSync(file, src);
console.log("patched expo-sqlite worker");
