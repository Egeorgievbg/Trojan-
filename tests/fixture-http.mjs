// Local QA only. Never imported by the production API or static build.
import {createServer} from 'node:http';
import {once} from 'node:events';
import {readFile,realpath} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep,extname} from 'node:path';
import {randomBytes} from 'node:crypto';
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp','.png':'image/png'};
const maxBody=1024*1024;
export async function startFixtureHTTP({root,initialize,port=0}){
 const base=await realpath(root),server=createServer(),key=randomBytes(32).toString('base64url');
 let fixture,used=false,closed=false;
 server.listen(port,'127.0.0.1');await once(server,'listening');
 const host='127.0.0.1:'+server.address().port,origin='http://'+host;
 const close=async()=>{if(closed)return;closed=true;server.closeAllConnections();await new Promise(r=>server.close(r));await fixture?.close?.();};
 try{fixture=await initialize(origin);}catch(error){await close();throw error;}
 server.on('request',async(req,res)=>{
  const send=(code,message)=>{res.statusCode=code;res.setHeader('Content-Type','application/json');res.end(JSON.stringify({message}));};
  res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');
  try{
   if(req.headers.host!==host||req.headers.origin&&req.headers.origin!==origin||req.headers['sec-fetch-site']==='cross-site')return send(403,'Local fixture only');
   const url=new URL(req.url,origin);if(url.origin!==origin)return send(403,'Local fixture only');
   if(!['GET','HEAD','POST'].includes(req.method))return send(405,'Unsupported method');
   if(url.pathname==='/__fixture/admin'){
    if(req.method!=='GET'||used||url.searchParams.get('key')!==key)return send(403,'Invalid fixture login');
    used=true;res.statusCode=303;res.setHeader('Set-Cookie','troian_admin='+encodeURIComponent(fixture.organizer)+'; Path=/; HttpOnly; SameSite=Lax; Secure');res.setHeader('Location','/#admin-event');return res.end();
   }
   if(url.pathname.startsWith('/api/')){
    // Never call external AI, OAuth, notification delivery or push registration in the fixture.
    if(/^\/api\/(?:auth\/|v2\/(?:guest\/ai$|(?:guest|admin)\/push\/(?:subscribe|unsubscribe)$|admin\/notifications\/send$))/.test(url.pathname))return send(403,'External delivery disabled in fixture');
    if(req.method==='HEAD')return send(405,'Unsupported method');
    const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>maxBody)return send(413,'Fixture request too large');chunks.push(chunk);}
    let body;try{body=size?JSON.parse(Buffer.concat(chunks).toString('utf8')):undefined;}catch{return send(400,'Invalid JSON');}
    const query=Object.fromEntries(url.searchParams);delete query.path;
    res.status=n=>{res.statusCode=n;return res;};res.json=v=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(v));};
    res.redirect=(n,location)=>{res.statusCode=n;res.setHeader('Location',location);res.end();};
    await fixture.handler(Object.assign(req,{body,query}),res);return;
   }
   if(req.method==='POST')return send(405,'Unsupported method');
   const path=url.pathname==='/'||url.pathname==='/thank-you'?'/index.html':decodeURIComponent(url.pathname);
   const file=await realpath(resolve(base,'.'+path));const rel=relative(base,file);
   if(rel==='..'||rel.startsWith('..'+sep)||isAbsolute(rel))return send(403,'Outside fixture assets');
   const data=await readFile(file);res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');res.end(req.method==='HEAD'?undefined:data);
  }catch{if(!res.headersSent)send(404,'Fixture resource unavailable');else res.end();}
 });
 return {origin,fixture,adminURL:origin+'/__fixture/admin?key='+key,close};
}
