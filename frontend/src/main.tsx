import {createRoot} from 'react-dom/client';
import App from './App';
import {initialize} from './utils/server';
import './index.css';
try{document.documentElement.dataset.theme=localStorage.getItem('zeta-theme')||'light';}catch{}
const rootEl=document.getElementById('root')!;
// Dashboard v2.6.18: rute /dashboard/* dirender shell dashboard, bukan
// aplikasi user. Percabangan di titik paling atas ini saja yang diubah;
// logika aplikasi user di bawah tidak disentuh. DashboardApp dimuat
// malas supaya CSS/JS Astryx tidak pernah masuk bundle aplikasi user.
if(window.location.pathname.startsWith('/dashboard/')){
  import('./dashboard/DashboardApp').then((m)=>{createRoot(rootEl).render(<m.default/>);}).catch(()=>{rootEl.innerHTML='<div class="zeta-boot" role="alert"><div class="zeta-boot-mark">Z</div><h1>ZETA</h1><p>Dashboard gagal dimuat. Muat ulang halaman.</p></div>';});
}else{
let mounted=false;
const mount=()=>{if(mounted)return;mounted=true;createRoot(rootEl).render(<App/>);};
// Layar muat maksimal 1 detik: App dipasang begitu bootstrap selesai ATAU setelah 1 detik,
// mana yang dulu. Data bootstrap menyusul lewat refresh dan App me-render ulang saat tiba.
const boot=initialize();
boot.then(mount).catch(()=>{if(!mounted){rootEl.innerHTML='<div class="zeta-boot" role="alert"><div class="zeta-boot-mark">Z</div><h1>ZETA</h1><p>Server Zeta belum siap. Jalankan php spark zeta:install lalu muat ulang halaman.</p></div>';}});
setTimeout(mount,1000);
}
