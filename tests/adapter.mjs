import { sqliteBinding } from '../server/local-storage.js';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
export function makeEnvironment(){
  const raw=new DatabaseSync(':memory:');
  raw.exec(readFileSync(new URL('../server/schema.sql',import.meta.url),'utf8'));
  const DB=sqliteBinding(raw);
  const files=new Map();
  return {DB,MEDIA:{put:(id,bytes)=>files.set(id,bytes),get:id=>files.has(id)?{body:new Blob([files.get(id)]).stream()}:null,delete:id=>files.delete(id)}};
}
