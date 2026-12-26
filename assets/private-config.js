// User configuration is private and delivered only after authenticated requests.
let config;
export async function loadOriginalTrip(){
 const r=await fetch('/api/private-config',{cache:'no-store',credentials:'same-origin'});
 if(!r.ok)throw Error('기존 데이터 이전 또는 로그인 확인이 필요합니다.');
 config=await r.json();
 if(!config?.moneyDefaults||!config?.originalTrip||!config.originalTrip.id)throw Error('개인 설정 이전이 완료되지 않았습니다.');
 return structuredClone(config.originalTrip);
}
export function createMoneyDefaults(){if(!config)throw Error('개인 설정이 아직 없습니다.');return structuredClone(config.moneyDefaults)}
export function defaultTripPeople(trip){return trip.id===config?.originalTrip?.id?Number(config.originalTripPeople)||1:1}
