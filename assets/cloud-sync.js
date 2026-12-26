// DEMO ONLY: no network, accounts, production data or deployment credentials.
// Private production cloud-sync.js is never replaced by this file.
export async function startSync(local){return local||{}}
export function queueSync(){}
export async function flush(){}
export async function pullSync(){throw Error('개발용 미리보기에서는 실제 DB를 사용하지 않습니다.')}
export function watchSync(){return ()=>{}}
export async function syncGithub(){return 0}
