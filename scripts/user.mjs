import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { hashPassword, strongPassword } from '../server/auth.js';
import {cloudConfig,cloudApi} from './cloud.mjs';
import { openLocal } from '../server/local-storage.js';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const hashOnly = process.argv.includes('--hosted');
const login = process.argv[2]?.trim().toLowerCase();
if (!/^[a-z0-9_.-]{3,64}$/.test(login || '')) {
  console.error('Ishlatish: npm run user:add -- LOGIN [--admin | --hosted]');process.exit(1);
}
let masked=false;
const output = new Writable({write(chunk,_encoding,done){if(!masked)process.stdout.write(chunk);done();}});
const rl=createInterface({input:process.stdin,output,terminal:Boolean(process.stdin.isTTY)});
try {
  const name = hashOnly ? login : (await rl.question('Profil nomi: ')).trim() || login;
  process.stdout.write('Parol (yozuv yashiriladi): '); masked=true;
  const password = await rl.question('');
  masked=false;process.stdout.write('\n');
  if(!strongPassword(password))throw Error('Kamida 8 belgi, bitta katta harf, raqam va maxsus belgi kiriting.');
  if(name.length>80)throw Error('Profil nomi 80 belgigacha bo‘lsin.');
  const hash = await hashPassword(password);
  if(hashOnly) {
    console.log('Sites muhitida saqlang:\nHAVO_OWNER_LOGIN='+login+'\nHAVO_OWNER_HASH='+hash);
  } else if(cloudConfig()) {
    const cloud=cloudConfig();
    const adminLogin=await rl.question('Bulut administratori logini: ');
    process.stdout.write('Administrator paroli: ');masked=true;
    const adminPassword=await rl.question('');masked=false;process.stdout.write('\n');
    const post=(path,data,cookie='')=>cloudApi(new Request('http://localhost/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(data)}),cloud);
    const session=await post('login',{login:adminLogin,password:adminPassword});
    if(!session.ok)throw Error('Administrator hisobiga kirib bo‘lmadi.');
    const cookie=session.headers.getSetCookie().find(item=>item.startsWith('suhbat_sid='))?.split(';')[0];
    if(!cookie)throw Error('Administrator sessiyasi olinmadi.');
    try {
      const result=await post('admin/users',{name,login,password,role:process.argv.includes('--admin')?'admin':'user'},cookie);
      if(!result.ok)throw Error((await result.json()).error || 'Hisob yaratilmadi.');
      console.log('Hisob umumiy bazada yaratildi: '+login);
    } finally {await post('logout',{},cookie);}
  } else {
    const env=openLocal();
    try {
      const role=process.argv.includes('--admin')?'admin':'user';
      env.DB.prepare('INSERT INTO users(id,login,password_hash,name,role) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),login,hash,name,role).run();
      console.log('Hisob yaratildi: '+login);
    } finally {env.close();}
  }
} catch(error) {
  masked=false;console.error(error.message.includes('UNIQUE')?'Bu login band.':error.message);process.exitCode=1;
} finally {rl.close();}
