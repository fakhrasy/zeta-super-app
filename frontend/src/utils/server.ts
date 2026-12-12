type Snapshot = {user:any;accounts:any[];data:Record<string,any>;csrf?:string;demo?:boolean};
let state:Snapshot={user:null,accounts:[],data:{}};
let csrf='';let dirty=false;let busy:Promise<boolean>|null=null;let timer:ReturnType<typeof setTimeout>|null=null;
const maps=new Set(['zeta-carts-v2','zeta-food-carts-v1','zeta-chat-read-v1','zeta-driver-availability-v2','zeta-delivery-locations-v1','zeta-wishlist-v1']);
let confirmed:Record<string,any>={};
const clone=<T,>(v:T):T=>structuredClone(v);
const emit=()=>window.dispatchEvent(new Event('zeta-server-data'));
export const serverState=()=>state;
export function cached<T>(key:string,fallback:T):T{return state.data[key]??fallback;}
export async function api(path:string,body?:unknown){
 const res=await fetch('/api/'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Zeta-CSRF':csrf},body:body===undefined?undefined:JSON.stringify(body)});
 const data=await res.json();if(!res.ok)throw Error(data.error||'Server tidak dapat dihubungi.');return data;
}
function accept(next:Snapshot){state={...state,...next};if(next.csrf)csrf=next.csrf;confirmed=clone(state.data);emit();window.dispatchEvent(new Event('zeta-accounts-updated'));}
export async function refresh(){if(dirty||busy)return;const next=await api('bootstrap');if(!dirty&&!busy)accept(next);}
// shortcut: state di-polling tiap 4 detik, bukan WebSocket; upgrade saat ada server WebSocket.
export async function initialize(){await refresh();setInterval(()=>{if(!document.hidden&&!dirty&&!busy)void refresh().catch(()=>{});},4000);}
export function save<T>(key:string,value:T){state.data[key]=value;dirty=true;emit();if(timer)clearTimeout(timer);timer=setTimeout(()=>void flush(),100);}
function records(key:string,v:any):Record<string,any>{return maps.has(key)?(v||{}):Object.fromEntries((v||[]).map((x:any)=>[x.id,x]));}
export async function flush():Promise<boolean>{
 if(busy){const ok=await busy;if(!ok)return false;return dirty?flush():true;}
 if(!dirty)return true;if(timer)clearTimeout(timer);timer=null;
 const sending=clone(state.data);const changes:any[]=[];
 for(const key of Object.keys(sending)){const old=records(key,confirmed[key]),next=records(key,sending[key]);for(const id of new Set([...Object.keys(old),...Object.keys(next)])){if(JSON.stringify(old[id])!==JSON.stringify(next[id]))changes.push({key,id,before:old[id]??null,after:next[id]??null});}}
 dirty=false;
 if(!changes.length){return true;}
 /* BANNER TAMU (8 Des 2026): tamu tidak bisa menyimpan ke server —
    POST /api/patch selalu 401 "Silakan masuk sebelum menyimpan." — jadi
    jangan coba menyimpan sama sekali; perubahan tamu hanya lokal
    (mis. lokasi antar dari auto-locate di halaman Makanan, yang jalan
    saat halaman dibuka tanpa klik apa pun). Tanpa ini, sekadar membuka
    /makanan sebagai tamu sudah memicu banner merah "gagal disimpan".
    Perilaku saat login tidak berubah. */
 if(!state.user){return true;}
 busy=(async()=>{try{const result=await api('patch',{changes});const later=clone(state.data);const hadLater=dirty;accept(result);if(hadLater){for(const key of Object.keys(later))if(JSON.stringify(later[key])!==JSON.stringify(sending[key]))state.data[key]=later[key];dirty=true;emit();}return true;}catch(e){dirty=false;state.data=clone(confirmed);emit();/* ITEM 1 / temuan 9: jangan buang perubahan diam-diam — beri tahu pengguna lewat banner error global App (pola yang sama seperti zeta-storage-error). */const msg=(e as Error)?.message||'Server tidak dapat dihubungi.';window.dispatchEvent(new CustomEvent('zeta-save-error',{detail:`Perubahan terakhir gagal disimpan ke server (${msg}) Muat ulang halaman dan coba lagi.`}));try{accept(await api('bootstrap'));}catch{}return false;}finally{busy=null;}})();
 return busy;
}
export async function authAction(path:string,body:unknown={}){try{if(!(await flush()))return {success:false,error:'Perubahan sebelumnya gagal disimpan.'};const result=await api(path,body);accept(await api('bootstrap'));return result;}catch(e){return {success:false,error:(e as Error).message};}}
if(typeof window!=='undefined')window.addEventListener('beforeunload',(e)=>{if(dirty||busy){e.preventDefault();e.returnValue='';}});
