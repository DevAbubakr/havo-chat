// Only the exact owner-approved snapshot can be imported. No credentials or user data are embedded.
const snapshotDigest='a122aac6785be22623c78cd986477769dde99ab6c70e01bca836828790f040db';
const tables=['users','contacts','attachments','messages','revisions','email_identities','message_reads'];
const fingerprint=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');

export async function importLocal(request,env) {
  if(request.method!=='POST' || request.headers.get('Content-Type')!=='application/json')return new Response(null,{status:404});
  const bytes=await request.arrayBuffer();
  if(await fingerprint(bytes)!==snapshotDigest)return new Response(null,{status:403});
  const {rows,files}=JSON.parse(new TextDecoder().decode(bytes));
  const populated=await env.DB.prepare('SELECT id FROM users LIMIT 1').first();
  if(!populated){
    for(const [key,value] of Object.entries(files)){
      const data=Uint8Array.from(atob(value),c=>c.charCodeAt(0));
      await env.MEDIA.put(key,data);
    }
    const inserts=[];
    for(const table of tables)for(const row of rows[table]){
      const columns=Object.keys(row);
      inserts.push(env.DB.prepare('INSERT INTO '+table+' ('+columns.join(',')+') VALUES ('+columns.map(()=>'?').join(',')+')').bind(...Object.values(row)));
    }
    await env.DB.batch(inserts);
  }
  // Also handles a retry if the HTTP connection closed after the transaction committed.
  const counts={};
  for(const table of tables){
    const {results}=await env.DB.prepare('SELECT * FROM '+table+' ORDER BY rowid').all();
    if(results.length!==rows[table].length || results.some((r,i)=>Object.keys(rows[table][i]).some(k=>r[k]!==rows[table][i][k])))return new Response(null,{status:409});
    counts[table]=results.length;
  }
  for(const [id,value] of Object.entries(files)){
    const object=await env.MEDIA.get(id);
    if(!object || await fingerprint(await object.arrayBuffer())!==await fingerprint(Uint8Array.from(atob(value),c=>c.charCodeAt(0))))return new Response(null,{status:409});
  }
  return Response.json({digest:snapshotDigest,counts});
}
