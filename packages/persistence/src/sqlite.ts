import type {DatabaseSync} from "node:sqlite";
export function configureDatabase(db:DatabaseSync):void{
 db.exec("PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL; PRAGMA journal_mode=WAL;");
}