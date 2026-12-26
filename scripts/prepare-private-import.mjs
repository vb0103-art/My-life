// Run ONLY in a trusted private workspace, with a freshly exported synced backup.
import {readFile,writeFile,readdir,realpath} from 'node:fs/promises';
import {resolve,relative,dirname,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const [backupPath,privateSourceDir,outputPath]=process.argv.slice(2);
if(!backupPath||!privateSourceDir||!outputPath)throw Error('Usage: node scripts/prepare-private-import.mjs <synced-backup.json> <private-site-checkout> <private-output.sql>');
const repo=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const out=resolve(outputPath),outDir=await realpath(dirname(out));
const actualOut=resolve(outDir,out.split(sep).pop());
if(actualOut===repo||actualOut.startsWith(repo+sep))throw Error('Private SQL must be outside the public repository');
const backup=JSON.parse(await readFile(backupPath,'utf8')),state=backup.state;
if(backup.version!==1||!Array.isArray(state?.trips)||!state.records||!state.edits)throw Error('Invalid MY LIFE backup');
const root=resolve(privateSourceDir,'assets');
const privModule=await readFile(resolve(root,'private-config.js'),'utf8');
const {createMoneyDefaults,defaultTripPeople}=await import('data:text/javascript;base64,'+Buffer.from(privModule).toString('base64'));
const originalTrip=JSON.parse(await readFile(resolve(root,'data/finland.json'),'utf8'));
const note=(await readFile(resolve(root,'app.js'),'utf8')).match(/<small>(원본 기준 [^<]+)<\/small>/)?.[1];
if(note&&originalTrip.exchange)originalTrip.exchange.note=note;
const config={moneyDefaults:createMoneyDefaults(),originalTrip,originalTripPeople:defaultTripPeople(originalTrip)};
const literal=v=>{v=String(v);if(v.includes('\0'))throw Error('NUL character in import');return "'"+v.replaceAll("'","''")+"'"};
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml'};
const statements=[
 "INSERT INTO life_state (user_id,body,version,updated_at) VALUES ('shared',"+literal(JSON.stringify(state))+",1,"+literal(new Date().toISOString())+");",
 "INSERT INTO life_config (id,body) VALUES ('shared',"+literal(JSON.stringify(config))+");"
];
async function visit(dir){for(const item of await readdir(dir,{withFileTypes:true})){
 const p=resolve(dir,item.name);
 if(item.isDirectory())await visit(p);
 else if(item.isFile()){
  const type=mime[extname(p)];
  if(!type)throw Error('Unsupported private asset type: '+extname(p));
  statements.push('INSERT INTO private_assets (path,content_type,body) VALUES ('+[relative(root,p).split(sep).join('/'),type,await readFile(p,'utf8')].map(literal).join(',')+');');
 }else throw Error('Unexpected private asset');
}}
await visit(resolve(root,'data'));await visit(resolve(root,'travel'));
await writeFile(actualOut,statements.join('\n')+'\n',{mode:0o600,flag:'wx'});
console.log('Private import SQL generated outside repository. Do not commit, share, or upload it to GitHub.');
