// Each rendered chat keeps its account identity even if a different tab switches cookies.
let accountId;
export function bindAccount(id) { accountId=id; }
export async function accountFetch(path,options={}) {
  const headers=new Headers(options.headers);
  if (accountId) headers.set('X-Havo-Account',accountId);
  const response=await fetch(path,{...options,headers});
  if (response.headers.get('X-Havo-Account-Changed')==='1') location.reload();
  return response;
}
export function accountChanged() {
  try { localStorage.setItem('havo-account-change',crypto.randomUUID()); } catch {}
  location.reload();
}
