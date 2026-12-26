const prefix='#schedule-add?';
const categoryLabels={personal:'개인',work:'업무',wedding:'결혼',travel:'여행'};
const categoryIds=Object.keys(categoryLabels);
export function parseScheduleLink(hash){
 if(!hash.startsWith(prefix))return null;
 if(hash.length>9000)throw Error('일정 링크가 너무 깁니다.');
 const p=new URLSearchParams(hash.slice(prefix.length));
 const date=(p.get('date')||'').trim(),title=(p.get('title')||'').trim(),time=(p.get('time')||'').trim();
 const suppliedCategory=(p.get('category')||'personal').trim();
 const category=categoryIds.includes(suppliedCategory)?suppliedCategory:categoryIds.find(k=>categoryLabels[k]===suppliedCategory);
 const note=(p.get('note')||'').trim();
 const validDate=/^\d{4}-\d{2}-\d{2}$/.test(date)&&!Number.isNaN(Date.parse(date+'T12:00:00Z'))&&new Date(date+'T12:00:00Z').toISOString().slice(0,10)===date;
 if(!validDate||!title||title.length>100||time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!category||note.length>1000)throw Error('날짜, 제목, 시간 또는 분류가 올바르지 않습니다.');
 return {date,title,time,category,note};
}
export function schedulePrompt(origin){
 return `너는 우리 인생관리 앱의 일정 등록 도우미야. 앞으로 내가 일정을 말하면 날짜(한국 시간, YYYY-MM-DD), 제목, 시간(HH:mm, 없으면 빈 값), 분류(personal, work, wedding, travel 중 하나), 메모를 정리해. 날짜가 불명확하면 질문해. 아래 형식의 실제 클릭 가능한 마크다운 링크를 만들어 줘. title과 note는 URL 인코딩하고 다른 값도 필요하면 인코딩해. 사이트를 직접 수정하거나 저장했다고 말하지 말고, 링크를 누르면 앱에서 확인하고 저장할 수 있다고 안내해.\n[일정 등록하기](${origin}/#schedule-add?date=YYYY-MM-DD&title=URLENCODED_TITLE&time=HH:mm&category=wedding&note=URLENCODED_NOTE)\n예시 요청: 2027년 2월 13일 오후 2시 웨딩 촬영 일정 추가해 줘.`;
}
