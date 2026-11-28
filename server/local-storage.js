import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, createReadStream } from 'node:fs';
import { writeFile, unlink, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Readable } from 'node:stream';

export function sqliteBinding(raw) {
  return {
    prepare(query) {
      return {bind(...args) {
        const stmt = raw.prepare(query);
        return {
          first: () => stmt.get(...args) ?? null,
          all: () => ({results: stmt.all(...args)}),
          run: () => ({meta: stmt.run(...args)})
        };
      }};
    },
    batch(statements) {
      raw.exec('BEGIN IMMEDIATE');
      try {
        const changes = statements.map(stmt => stmt.run());
        raw.exec('COMMIT');
        return changes;
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    }
  };
}

export function openLocal(directory = process.env.HAVO_DATA || '.havo') {
  const root = resolve(directory);
  const uploads = join(root, 'media');
  mkdirSync(uploads, {recursive:true,mode:0o700});
  const raw = new DatabaseSync(join(root,'chat.sqlite'));
  raw.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
  raw.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
  function filename(id) {
    if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('Fayl identifikatori xato.');
    return join(uploads,id);
  }
  return {DB:sqliteBinding(raw),close:()=>raw.close(),MEDIA:{
    put:(id,bytes)=>writeFile(filename(id),bytes,{flag:'wx',mode:0o600}),
    delete:id=>unlink(filename(id)),
    async get(id,options) {
      const path = filename(id);
      try { await stat(path); } catch(error) {if(error.code==='ENOENT')return null;throw error;}
      const range = options?.range;
      const optionsForStream = range ? {start:range.offset,end:range.offset+range.length-1} : {};
      return {body:Readable.toWeb(createReadStream(path,optionsForStream)),range};
    }
  }};
}
