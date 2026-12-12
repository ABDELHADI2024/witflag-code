import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {configureDatabase} from "./sqlite.ts";
import {ensureSchema} from "./migrate.ts";
test("migration failure rolls back schema and version",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  ensureSchema(db,"fixture",1,"CREATE TABLE fixture(id INTEGER)");
  assert.throws(()=>ensureSchema(db,"fixture",2,"", [["ALTER TABLE fixture ADD COLUMN value TEXT","INVALID SQL"]]));
  assert.equal(db.prepare("SELECT version FROM schema_versions WHERE schema='fixture'").get()?.version,1);
  assert.equal(db.prepare("PRAGMA table_info(fixture)").all().length,1);
 }finally{db.close();}
});
test("future schema is rejected",()=>{
 const db=new DatabaseSync(":memory:");
 try{ensureSchema(db,"fixture",2,"CREATE TABLE fixture(id INTEGER)", [["ALTER TABLE fixture ADD COLUMN name TEXT"]]);assert.throws(()=>ensureSchema(db,"fixture",1,""),/Unsupported schema version/);}finally{db.close();}
});
test("ordered migrations run once and remain idempotent",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  ensureSchema(db,"fixture",1,"CREATE TABLE fixture(id INTEGER)");
  ensureSchema(db,"fixture",3,"", [["ALTER TABLE fixture ADD COLUMN name TEXT"],["CREATE INDEX fixture_name ON fixture(name)"]]);
  ensureSchema(db,"fixture",3,"", [["INVALID SQL"],["INVALID SQL"]]);
  assert.equal(db.prepare("SELECT version FROM schema_versions WHERE schema='fixture'").get()?.version,3);
  assert.equal(db.prepare("PRAGMA table_info(fixture)").all().length,2);
  assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='index' AND name='fixture_name'").get()?.n,1);
 }finally{db.close();}
});
test("version zero legacy table upgrades as the initial schema",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  db.exec("CREATE TABLE fixture(id INTEGER)");
  ensureSchema(db,"fixture",2,"", [["ALTER TABLE fixture ADD COLUMN name TEXT"]]);
  assert.equal(db.prepare("SELECT version FROM schema_versions WHERE schema='fixture'").get()?.version,2);
  assert.equal(db.prepare("PRAGMA table_info(fixture)").all().length,2);
 }finally{db.close();}
});
test("database pragmas enforce the shared durable defaults",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  configureDatabase(db);
  assert.equal(db.prepare("PRAGMA busy_timeout").get()?.timeout,5000);
  assert.equal(db.prepare("PRAGMA foreign_keys").get()?.foreign_keys,1);
  assert.equal(db.prepare("PRAGMA synchronous").get()?.synchronous,2);
 }finally{db.close();}
});
test("logical schemas migrate independently in one shared database",()=>{
 const db=new DatabaseSync(":memory:");
 try{
  ensureSchema(db,"first_store",1,"CREATE TABLE first_store(id INTEGER)");
  ensureSchema(db,"second_store",1,"CREATE TABLE second_store(id INTEGER)");
  assert.equal(db.prepare("SELECT version FROM schema_versions WHERE schema='first_store'").get()?.version,1);
  assert.equal(db.prepare("SELECT version FROM schema_versions WHERE schema='second_store'").get()?.version,1);
  assert.equal(db.prepare("PRAGMA user_version").get()?.user_version,1);
 }finally{db.close();}
});
