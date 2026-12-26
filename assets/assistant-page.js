import {parseCommand,previewCommand,connectionPrompt} from './assistant-command.js';
const $=s=>document.querySelector(s),input=$('#input'),notice=$('#notice'),review=$('#review'),save=$('#save'),preview=$('#preview'),success=$('#success');
const prompt=$('#prompt');prompt.value=connectionPrompt(location.origin);
let draft=null,busy=false;
const say=(s,kind='')=>{notice.textContent=s;notice.className='notice '+kind;notice.hidden=false};
const reset=()=>{draft=null;preview.hidden=true;save.disabled=true;success.hidden=true};
const lock=on=>{busy=on;review.disabled=on;save.disabled=on||!draft;input.readOnly=on;$('#cancel').disabled=on};
$('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(prompt.value);$('#copy').textContent='복사 완료'}catch{$('#prompt-details').open=true;prompt.focus();prompt.select();$('#copy').textContent='선택한 문구 복사'}};
function element(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e}
async function check(){
 if(busy)return;reset();lock(true);notice.hidden=true;
 try{
  const cmd=parseCommand(input.value,location.origin);
  const r=await fetch('/api/state',{cache:'no-store',credentials:'same-origin',redirect:'error'});
  if(!r.ok)throw Error('공동 기록 연결에 실패했습니다. 앱 연결 상태를 확인해 주세요.');
  const current=await r.json();if(!Number.isInteger(current.version))throw Error('기존 기록을 확인할 수 없습니다.');
  const result=previewCommand(current.state,cmd);
  draft={version:current.version,state:result.state};
  const list=$('#changes');list.replaceChildren();
  for(const row of result.changes){const card=element('section',undefined,'diff');card.append(element('strong',row.label),element('span','기존'),element('p',row.before),element('span','변경 후'),element('p',row.after,'after'));list.append(card)}
  preview.hidden=false;say(result.changes.length+'개 변경을 확인해 주세요. 아직 저장되지 않았습니다.'+(current.publicMode?' 공개 기록에 반영됩니다.':''));
 }catch(e){say(e.message||'변경을 확인하지 못했습니다.','error')}finally{lock(false)}
}
input.addEventListener('input',()=>{reset();notice.hidden=true});
review.onclick=check;
$('#cancel').onclick=()=>{reset();input.value='';notice.hidden=true};
save.onclick=async()=>{
 if(busy||!draft)return;const body=draft;lock(true);
 try{
  const r=await fetch('/api/state',{method:'PUT',credentials:'same-origin',redirect:'error',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  if(r.status===409){reset();say('다른 기기에서 기록이 변경됐습니다. 변경 내용 미리보기를 다시 눌러 최신 기록을 기준으로 확인하세요.','error');return}
  if(!r.ok)throw Error('서버 저장이 확인되지 않았습니다. 기존 앱에서 최신 기록을 확인한 뒤 다시 시도하세요.');
  const res=await r.json();if(res.version!==body.version+1)throw Error('저장 결과 확인 실패. 기존 기록을 확인해 주세요.');
  reset();input.value='';success.hidden=false;say('공동 저장소에 저장했습니다. 상대방 앱에서도 최신 기록을 볼 수 있어요.','good');
 }catch(e){reset();say(e.message||'저장 결과를 확인하지 못했습니다. 다시 확인해 주세요.','error')}finally{lock(false)}
};
function loadHash(){if(!location.hash.startsWith('#cmd='))return;input.value=location.hash;history.replaceState(null,'',location.pathname);check()}
window.addEventListener('hashchange',()=>{if(!busy)loadHash()});loadHash();
