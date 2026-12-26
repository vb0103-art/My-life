const status=document.querySelector('#status'),form=document.querySelector('#import'),done=document.querySelector('#done'),submit=document.querySelector('#submit');
const update=(text,error=false)=>{status.textContent=text;status.dataset.error=String(error)};
async function ready(){
 try{
  const r=await fetch('/api/migration-status',{cache:'no-store',credentials:'same-origin'});
  if(!r.ok)throw Error();
  const s=await r.json();
  if(s.ready){form.hidden=true;done.hidden=false;update('이전이 완료된 공동 저장소입니다.');return}
  if(!s.empty){update('이미 일부 기록이 있습니다. 덮어쓰지 않고 작업을 중단합니다.',true);return}
  form.hidden=false;update('새 저장소가 준비됐습니다. 두 파일을 선택해 주세요.');
 }catch{update('로그인 또는 저장소 연결을 확인해 주세요.',true)}
}
form.addEventListener('submit',async e=>{
 e.preventDefault();
 if(!confirm('현재 최신 백업을 새 공동 저장소에 한 번만 복원할까요? 기존 앱은 변경되지 않습니다.'))return;
 submit.disabled=true;update('기존 기록을 안전하게 이전 중…');
 try{
  const a=document.querySelector('#backup').files[0],b=document.querySelector('#bundle').files[0];
  if(!a||!b||a.size+b.size>4500000)throw Error('파일을 확인해 주세요.');
  const backup=JSON.parse(await a.text()),bundle=JSON.parse(await b.text());
  const r=await fetch('/api/migrate',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({backup,bundle})});
  const data=await r.json();if(!r.ok||!data.ok)throw Error(data.error||'이전 실패');
  await ready();
 }catch(e){update(e.message||'파일 또는 로그인 상태를 확인하세요.',true);submit.disabled=false}
});
ready();
