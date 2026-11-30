// Building X-Ray data: the City 3D Massing match for a building, read from data/massing/<RSN % 64>.json.

const SHARDS = 64;                // must match scripts/build_massing.py
const shardCache = new Map();     // shard number -> Promise<{rsn: entry}>

// One building's massing entry (or null); shared with the map, which draws the same footprint.
export function loadMassing(rsn) {
  const k = Number(rsn) % SHARDS;
  if (!shardCache.has(k)) {
    shardCache.set(k, fetch(`data/massing/${k}.json`).then((r) => { if (!r.ok) throw new Error(`massing shard ${k}: ${r.status}`); return r.json(); })
      .catch((e) => { shardCache.delete(k); throw e; }));
  }
  return shardCache.get(k).then((d) => d[rsn] ?? null);
}
