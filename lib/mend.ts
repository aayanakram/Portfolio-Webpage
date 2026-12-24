/*
 * While a new version of the site is being put online, a page can arrive a moment before its own code and styles. The answer "not found"
 * may then be kept by the browser as long as the file itself would be (public/_headers), and an ordinary reload does not ask again.
 *
 * So this asks for such a file again, past the browser's copy, now and for about a minute and a half. When all of them are there it
 * loads the page anew, once per visit for the same files, so that a file that something in the browser blocks cannot make it go round.
 * It runs before the page's code. What failed even before that is found in the browser's list of what it loaded.
 */
export const WAITS = [0, 3000, 6000, 12000, 24000, 48000];

export const mendScript = `{const lost=new Set();let busy=false;const mend=async()=>{if(busy)return;busy=true;for(const wait of ${JSON.stringify(WAITS)}){await new Promise(go=>setTimeout(go,wait));const all=[...lost];const there=await Promise.all(all.map(file=>fetch(file,{cache:"reload"}).then(answer=>answer.ok,()=>false)));if(!there.every(Boolean)||all.length<lost.size)continue;try{const key="mended",files=all.sort().join();if(sessionStorage.getItem(key)===files)return;sessionStorage.setItem(key,files)}catch{return}location.reload();return}busy=false};const miss=file=>{if(file&&file.startsWith(location.origin+"/_next/static/")){lost.add(file);mend()}};addEventListener("error",({target})=>{if(target&&(target.tagName==="SCRIPT"||target.tagName==="LINK"))miss(target.src||target.href)},true);const look=()=>performance.getEntriesByType("resource").forEach(({name,responseStatus})=>responseStatus>=400&&miss(name));look();addEventListener("load",look)}`;
