import {DatabaseSync} from "node:sqlite";
import {configureDatabase} from "../../persistence/src/sqlite.ts";
import {ensureSchema} from "../../persistence/src/migrate.ts";
export interface StoredKey {providerId:string;origin:string;keyHash:string}
export function routeKey(providerId:string,origin:string):string{return JSON.stringify([providerId,origin]);}
export function originOf(endpoint:string):string{try{return new URL(endpoint).origin;}catch{throw Error("Invalid endpoint");}}
export class KeyVault{
  private readonly db:DatabaseSync;
  private readonly cache=new Map<string,string>();
  constructor(trustedPath:string){
    this.db=new DatabaseSync(trustedPath);
    try{configureDatabase(this.db);ensureSchema(this.db,"key_vault_v1",1,"CREATE TABLE IF NOT EXISTS key_vault_v1(provider TEXT NOT NULL, origin TEXT NOT NULL, key_hash TEXT NOT NULL, PRIMARY KEY(provider,origin));");}catch(error){this.db.close();throw error;}
    for(const row of this.db.prepare("SELECT provider,origin,key_hash FROM key_vault_v1").all() as {provider:string;origin:string;key_hash:string}[]){this.cache.set(routeKey(row.provider,row.origin),row.key_hash);}
  }
  approveRoute(providerId:string,origin:string,key:string):void{
    if(!providerId.trim()||!origin.trim()||!key.trim()||/[\r\n]/.test(key))throw Error("Invalid key binding");
    const k=routeKey(providerId,origin);
    this.db.exec("BEGIN IMMEDIATE");
    try{this.db.prepare("INSERT INTO key_vault_v1(provider,origin,key_hash) VALUES(?,?,?) ON CONFLICT(provider,origin) DO UPDATE SET key_hash=excluded.key_hash").run(providerId,origin,key);this.db.exec("COMMIT");}catch(e){try{this.db.exec("ROLLBACK");}catch{}throw e;}
    this.cache.set(k,key);
  }
  getKey(providerId:string,endpoint:string):string|undefined{
    const origin=originOf(endpoint);
    const key=this.cache.get(routeKey(providerId,origin));
    return key;
  }
  hasRoute(providerId:string,origin:string):boolean{return this.cache.has(routeKey(providerId,origin));}
  listRoutes():readonly {providerId:string;origin:string}[]{const out:{providerId:string;origin:string}[]=[];for(const k of this.cache.keys()){const [providerId,origin]=JSON.parse(k);out.push({providerId,origin});}return out;}
  close():void{this.db.close();}
}
