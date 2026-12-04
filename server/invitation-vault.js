import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { RequestError, validId } from './v2-data.js';

function key() {
  const secret=process.env.SESSION_SECRET || '';
  if(secret.length<32) throw new RequestError(503,'Защитеното съхранение на покани временно не е достъпно.');
  return hkdfSync('sha256',secret,'trojan-2027-invitation-vault','aes-256-gcm-v1',32);
}
export function sealInvitation(householdId,token) {
  if(!validId(householdId)||!/^[A-Za-z0-9_-]{43}$/.test(token))throw new RequestError(400,'Невалиден семеен линк.');
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(),iv);
  cipher.setAAD(Buffer.from(householdId));
  const bytes=Buffer.concat([cipher.update(token,'utf8'),cipher.final()]);
  return ['v1',iv.toString('base64url'),cipher.getAuthTag().toString('base64url'),bytes.toString('base64url')].join('.');
}
export function openInvitation(householdId,value) {
  try {
    const [version,iv,tag,data,...rest]=value.split('.');
    if(version!=='v1'||rest.length||!iv||!tag||!data)throw Error('format');
    const cipher=createDecipheriv('aes-256-gcm',key(),Buffer.from(iv,'base64url'));
    cipher.setAAD(Buffer.from(householdId));cipher.setAuthTag(Buffer.from(tag,'base64url'));
    const token=Buffer.concat([cipher.update(Buffer.from(data,'base64url')),cipher.final()]).toString('utf8');
    if(!/^[A-Za-z0-9_-]{43}$/.test(token))throw Error('token');
    return token;
  }catch{throw new RequestError(503,'Запазеният линк не може да се отключи. Постави същия оригинален линк, за да го запазиш отново.');}
}
export function parseInvitation(value) {
  try {
    if(typeof value!=='string'||value.length>2048)throw Error('length');
    const url=new URL(value.trim());
    if(url.protocol!=='https:'||url.username||url.password||url.port||url.pathname!=='/'||!url.hash.startsWith('#invite='))throw Error('url');
    const parts=decodeURIComponent(url.hash.slice(8)).split('.');
    if(parts.length!==2||!validId(parts[0])||!/^[A-Za-z0-9_-]{43}$/.test(parts[1]))throw Error('token');
    return {householdId:parts[0],token:parts[1]};
  }catch{throw new RequestError(400,'Постави целия съществуващ семеен линк от Viber.');}
}
export function invitationUrl(origin,id,token){return origin+'/#invite='+encodeURIComponent(id+'.'+token);}

export async function savedInvitation(db,id,origin,hash) {
  const [row]=await db`SELECT i.token_hash,i.token_ciphertext,i.expires_at FROM invitations i
    JOIN households h ON h.id=i.household_id WHERE i.household_id=${id} AND h.archived_at IS NULL`;
  if(!row)return {available:false,reason:'not-issued'};
  if(!row.token_ciphertext)return {available:false,reason:'not-saved'};
  const token=openInvitation(id,row.token_ciphertext);
  if(hash(token)!==row.token_hash)throw new RequestError(409,'Запазеният линк вече е сменен. Постави актуалния оригинален линк.');
  return {available:true,url:invitationUrl(origin,id,token),expired:Boolean(row.expires_at&&+new Date(row.expires_at)<=Date.now())};
}
