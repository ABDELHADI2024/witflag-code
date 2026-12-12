import type {DatabaseSync} from "node:sqlite";
export function ensureSchema(db:DatabaseSync,table:string,version:number,create:string,migrations:(readonly string[])[]=[]):void{
 if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(table)||!Number.isSafeInteger(version)||version<1||version>2147483647||!Array.isArray(migrations)||migrations.length>version-1||migrations.some(batch=>!Array.isArray(batch)||!batch.length||batch.some(sql=>typeof sql!=="string"||!sql.trim())))throw Error("Invalid schema definition");
 db.exec("BEGIN IMMEDIATE");
 try{
  db.exec("CREATE TABLE IF NOT EXISTS schema_versions(schema TEXT PRIMARY KEY,version INTEGER NOT NULL CHECK(version>0));");
  const versionRow=db.prepare("SELECT version FROM schema_versions WHERE schema=?").get(table) as {version:number}|undefined;
  const exists=db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name=?").get(table) as {n:number};
  let current=versionRow?Number(versionRow.version):(Number(exists.n)?1:0);
  if(!Number.isSafeInteger(current)||current<0||current>version)throw Error("Unsupported schema version");
  if(current===0){
   if(typeof create!=="string"||!create.trim())throw Error("Missing schema creation statement");
   db.exec(create);current=1;
   db.prepare("INSERT INTO schema_versions(schema,version) VALUES(?,?)").run(table,current);
  }else{
   if(!Number(exists.n))throw Error("Schema table missing");
   if(!versionRow)db.prepare("INSERT INTO schema_versions(schema,version) VALUES(?,?)").run(table,current);
  }
  while(current<version){
   const batch=migrations[current-1];
   if(!batch)throw Error("Missing schema migration");
   for(const sql of batch)db.exec(sql);
   current++;
   db.prepare("UPDATE schema_versions SET version=? WHERE schema=?").run(current,table);
  }
  if(!Number((db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name=?").get(table) as {n:number}).n))throw Error("Schema table missing after migration");
  const maxVersion=Number((db.prepare("SELECT COALESCE(MAX(version),0) AS version FROM schema_versions").get() as {version:number}).version);
  db.exec("PRAGMA user_version="+maxVersion);
  db.exec("COMMIT");
 }catch(error){try{db.exec("ROLLBACK");}catch(rollbackError){throw new AggregateError([error,rollbackError],"Schema migration and rollback failed");}throw error;}
}