// The append-only byte ledger remains authoritative. A query reads the
// summarized prefix and the yet-to-be-compacted tail in one SQLite snapshot.
// Boundaries are local midnight in Asia/Shanghai, exactly as in monthlyPeriod.
const dayStart='((at+28800000)/86400000)*86400000-28800000';

export function createUsageRollup(db){
 db.exec(`
  CREATE TABLE IF NOT EXISTS usage_by_day(
   user_id TEXT NOT NULL,node_id TEXT NOT NULL,at INTEGER NOT NULL,
   up INTEGER NOT NULL,down INTEGER NOT NULL,PRIMARY KEY(user_id,node_id,at)
  ) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS usage_progress(
   singleton INTEGER PRIMARY KEY CHECK(singleton=1),through_id INTEGER NOT NULL
  );
  INSERT OR IGNORE INTO usage_progress VALUES(1,0);
  CREATE VIEW IF NOT EXISTS usage_summary AS
   SELECT user_id,node_id,at,up,down FROM usage_by_day
   UNION ALL
   SELECT user_id,node_id,at,up,down FROM usage_events NOT INDEXED
    WHERE id>(SELECT through_id FROM usage_progress WHERE singleton=1);
 `);
 // Rare historical maintenance must not leave a stale derived balance.
 for(const [event,affected] of [['INSERT','NEW.id'],['UPDATE','min(OLD.id,NEW.id)'],['DELETE','OLD.id']]){
  db.exec(`CREATE TRIGGER IF NOT EXISTS usage_invalidate_${event}
   AFTER ${event} ON usage_events
   WHEN ${affected}<=(SELECT through_id FROM usage_progress WHERE singleton=1)
   BEGIN DELETE FROM usage_by_day; UPDATE usage_progress SET through_id=0 WHERE singleton=1; END;`);
 }
 const progress=db.prepare('SELECT through_id FROM usage_progress WHERE singleton=1');
 const batch=db.prepare('SELECT max(id) last,count(*) n FROM (SELECT id FROM usage_events WHERE id>? ORDER BY id LIMIT ?)');
 const summarize=db.prepare(`INSERT INTO usage_by_day(user_id,node_id,at,up,down)
  SELECT user_id,node_id,${dayStart},sum(up),sum(down) FROM usage_events
  WHERE id>? AND id<=? GROUP BY user_id,node_id,${dayStart}
  ON CONFLICT(user_id,node_id,at) DO UPDATE SET up=up+excluded.up,down=down+excluded.down`);
 const advance=db.prepare('UPDATE usage_progress SET through_id=? WHERE singleton=1');
 return function rollup(limit=10000){
  if(!Number.isSafeInteger(limit)||limit<1||limit>20000)throw Error('Invalid rollup size');
  db.exec('BEGIN IMMEDIATE');
  try{
   const from=progress.get().through_id;
   const {last,n}=batch.get(from,limit);
   if(n){summarize.run(from,last);advance.run(last);}
   db.exec('COMMIT');
   return n;
  }catch(error){db.exec('ROLLBACK');throw error;}
 };
}
