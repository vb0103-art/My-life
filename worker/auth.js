const cache=new Map();
const decoder=new TextDecoder('utf-8',{fatal:true});
const se=new TextEncoder();
function bytes(s){
 if(typeof s!=='string'||!s||!/^[-_A-Za-z0-9]+$/.test(s)||s.length%4===1)throw Error('Malformed JWT');
 return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
}
function parse(s){return JSON.parse(decoder.decode(bytes(s)))}
async function getKeys(domain,fetcher,force=false){
 const saved=cache.get(domain);
 if(!force&&saved&&saved.until>Date.now())return saved.keys;
 const r=await fetcher('https://'+domain+'/cdn-cgi/access/certs',{redirect:'error',headers:{accept:'application/json'}});
 if(!r.ok)throw Error('JWKS unavailable');
 const body=await r.json();
 if(!Array.isArray(body.keys)||body.keys.length>50)throw Error('Invalid JWKS');
 cache.set(domain,{keys:body.keys,until:Date.now()+300000});
 return body.keys;
}
export async function verifyAccess(request,env,fetcher=fetch){
 try{
  const domain=String(env.ACCESS_TEAM_DOMAIN||'').trim().toLowerCase();
  const aud=String(env.ACCESS_AUDIENCE||'').trim();
  const allowed=String(env.ALLOWED_EMAILS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
  if(!/^[a-z0-9][a-z0-9-]*\.cloudflareaccess\.com$/.test(domain)||!aud||new Set(allowed).size!==2)return null;
  const assertion=request.headers.get('Cf-Access-Jwt-Assertion');
  if(!assertion||assertion.length>16000)return null;
  const token=assertion.split('.');
  if(token.length!==3)return null;
  const [head,body,signature]=token,header=parse(head),claims=parse(body);
  if(header.alg!=='RS256'||typeof header.kid!=='string'||!header.kid)return null;
  const now=Math.floor(Date.now()/1000);
  if(claims.iss!=='https://'+domain||!(claims.aud===aud||Array.isArray(claims.aud)&&claims.aud.includes(aud))||!Number.isFinite(claims.exp)||claims.exp<=now||claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>now)||claims.iat!==undefined&&(!Number.isFinite(claims.iat)||claims.iat>now+30))return null;
  const email=typeof claims.email==='string'?claims.email.trim().toLowerCase():'';
  if(!allowed.includes(email)||claims.email_verified===false)return null;
  const select=keys=>keys.find(k=>k.kid===header.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig'));
  const key=select(await getKeys(domain,fetcher))||select(await getKeys(domain,fetcher,true));
  if(!key)return null;
  const imported=await crypto.subtle.importKey('jwk',key,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',imported,bytes(signature),se.encode(head+'.'+body)))return null;
  return {email};
 }catch{return null}
}
