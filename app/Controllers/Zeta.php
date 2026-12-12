<?php
namespace App\Controllers;
use App\Models\ZetaStore;
class Zeta extends BaseController {
 private function store():ZetaStore {return new ZetaStore();}
 private function actor():?array {$id=session('zeta_user');if(!$id)return null;$u=$this->store()->user($id);if(!$u)return null;$p=json_decode($u['profile'],true);if(($p['accountStatus']??'aktif')!=='aktif')return null;return $p;}
 private function token():string {if(!session('zeta_csrf'))session()->set('zeta_csrf',bin2hex(random_bytes(32)));return session('zeta_csrf');}
 private function demo():bool{return filter_var(env('zeta.demo',false),FILTER_VALIDATE_BOOLEAN)&&in_array($this->request->getIPAddress(),['127.0.0.1','::1'],true)&&ENVIRONMENT!=='production';}
 private function wrap(callable $fn,bool $write=false){try{if($write)ZetaStore::require(hash_equals($this->token(),$this->request->getHeaderLine('X-Zeta-CSRF')),'Sesi kedaluwarsa. Muat ulang halaman.',403);$r=$fn();return $this->response->setHeader('Cache-Control','no-store')->setJSON($r);}catch(\Throwable $e){$code=in_array($e->getCode(),[401,403,409,422])?$e->getCode():500;
  // A8: percobaan yang ditolak server dicatat ke audit_events (aksi 'ditolak').
  if($code===403||$code===422){try{$actor=$this->actor();if($actor!==null)$this->store()->audit($actor['id'],'ditolak',$this->request->getUri()->getPath().' | '.mb_substr($e->getMessage(),0,120));}catch(\Throwable){}}
  log_message('error','Zeta: '.$e->getMessage());return $this->response->setStatusCode($code)->setJSON(['success'=>false,'error'=>$code===500?'Server gagal menyimpan data. Periksa log aplikasi.':$e->getMessage()]);}}
 private function body():array{return $this->request->getJSON(true)??[];}
 public function index(){return view('zeta');}
 public function dashboardAdmin(){return $this->dashboard('admin');}
 public function dashboardToko(){return $this->dashboard('toko');}
 public function dashboardTokoMakanan(){return $this->dashboard('toko-makanan');}
 public function dashboardDriver(){return $this->dashboard('driver');}
 /** FIX2 BUG-1: penangkap sub-halaman /dashboard/<slug>/... (deep link /
  * refresh). Slug peran = segmen pertama; slug tak dikenal -> 404 CI4
  * biasa. Guard peran yang sama seperti dashboard() berlaku. */
 public function dashboardSub(string $sisa=''){ $slug=explode('/',$sisa)[0]??''; if(!in_array($slug,['admin','toko','toko-makanan','driver'],true)) throw \CodeIgniter\Exceptions\PageNotFoundException::forPageNotFound(); return $this->dashboard($slug); }
 /** Role-guard SISI SERVER untuk /dashboard/* (v2.6.18, desain §2.1):
  * belum login -> redirect ke / (halaman login); peran tidak cocok ->
  * halaman "tidak punya akses" (403), BUKAN redirect diam-diam. Satu akun
  * satu peran dashboard; peran dari role di profil users. Bila lolos,
  * sajikan SPA yang sama seperti index() supaya deep link bekerja; mode
  * dashboard dikenali klien dari pathname /dashboard/*. */
 private function dashboard(string $slug){
  $labels=['admin'=>'Admin','toko'=>'Merchant (Pemilik Toko)','toko-makanan'=>'Toko Makanan','driver'=>'Driver'];
  $roles=['admin'=>'admin','toko'=>'merchant','toko-makanan'=>'merchant','driver'=>'driver'];
  $a=$this->actor();
  if($a===null)return $this->response->setStatusCode(302)->setHeader('Location','/');
  if(($a['role']??'')!==$roles[$slug])return $this->response->setStatusCode(403)->setBody(view('dashboard_denied',['need'=>$labels[$slug],'have'=>$a['name']??'','role'=>$a['role']??'']));
  // v2.6.20: /dashboard/toko-makanan hanya untuk merchant MAKANAN.
  // storeType dari profil; bila kosong default 'food' (sama seperti
  // ZetaStore::seedStore/register). Merchant retail -> 403 di sini,
  // jadi tidak pernah sampai ke SPA maupun bootstrap.
  if($slug==='toko-makanan'&&($a['storeType']??'food')!=='food')return $this->response->setStatusCode(403)->setBody(view('dashboard_denied',['need'=>$labels[$slug],'have'=>$a['name']??'','role'=>$a['role']??'']));
  // v2.6.20 D-01: merchant MAKANAN yang membuka /dashboard/toko dialihkan
  // ke /dashboard/toko-makanan (302 server-side). Arah sebaliknya (retail
  // ke /dashboard/toko-makanan) tetap 403 di atas, tidak diubah.
  if($slug==='toko'&&($a['storeType']??'food')==='food')return $this->response->setStatusCode(302)->setHeader('Location','/dashboard/toko-makanan');
  return view('zeta');
 }
 /** R-1 (revisi /akun, 16 Nov 2026): penangkap sub-halaman /akun/<slug>.
  * Slug pertama harus salah satu whitelist; slug lain -> 404 CI4 (bukan
  * SPA, bukan redirect diam-diam). Guard peran yang sama seperti
  * dashboard() berlaku di akunGuard(). */
 public function akunSub(string $sisa=''){ $slug=explode('/',$sisa)[0]??''; if(!in_array($slug,['pesanan','chat','voucher','pengaturan'],true)) throw \CodeIgniter\Exceptions\PageNotFoundException::forPageNotFound(); return $this->akunGuard(); }
 /** R-1: role-guard SISI SERVER untuk /akun* (meniru dashboard()):
  * belum login -> 302 ke / (tempat modal login dibuka); peran bukan
  * buyer -> 302 ke dashboard perannya (bukan panel buyer, bukan jalan
  * buntu). Buyer -> SPA yang sama; sub-halaman dipilih React dari
  * pathname. Respons no-store supaya halaman akun tidak tersaji dari
  * cache ke sesi lain. Gate React di App/Operations hanya lapis kedua. */
 public function akun(){return $this->akunGuard();}
 private function akunGuard(){
  $a=$this->actor();
  // FIX A3 (16 Nov 2026): tamu yang di-302 dari /akun* membawa tujuan di
  // ?next= supaya setelah login SPA bisa kembali ke sana (bukan ke /).
  // Hanya path /akun* whitelist yang diteruskan — nilai lain dibuang klien.
  // Awalan /index.php (spark serve lokal, tanpa rewrite .htaccess) dibuang
  // supaya nilainya sama dengan path yang dilihat SPA di hosting.
  if($a===null){$p=$this->request->getUri()->getPath();$p=preg_replace('#^/index\.php#','',$p);return $this->response->setStatusCode(302)->setHeader('Location','/?next='.rawurlencode($p));}
  if(($a['role']??'')!=='buyer'){
   $url=($a['role']??'')==='admin'?'/dashboard/admin':(($a['role']??'')==='driver'?'/dashboard/driver':(($a['storeType']??'food')==='retail'?'/dashboard/toko':'/dashboard/toko-makanan'));
   return $this->response->setStatusCode(302)->setHeader('Location',$url);
  }
  return $this->response->setHeader('Cache-Control','no-store')->setBody(view('zeta'));
 }
 /** Bootstrap TERFILTER per peran untuk dashboard (v2.6.18, opsi b desain
  * §2.2). Mengembalikan HANYA data yang boleh dilihat peran itu — lihat
  * ZetaStore::dashboardSnapshot(). Buyer mendapat 403. Bentuk respons
  * sama seperti /api/bootstrap ditambah 'dashboardRole'. */
 public function dashboardBootstrap(){return $this->wrap(function(){
  $a=$this->actor();ZetaStore::require($a!==null,'Silakan masuk.',401);
  $role=ZetaStore::dashboardRole($a);ZetaStore::require($role!==null,'Dashboard hanya untuk admin, merchant, atau driver.',403);
  $st=$this->store();$st->expireUnpaidOrders();$st->dispatchSimulatedOrders();
  return [...$st->dashboardSnapshot($a,$role),'csrf'=>$this->token(),'demo'=>$this->demo(),'dashboardRole'=>$role];
 });}
 /** v2.6.18 fix: GET /api/dashboard/aggregates — agregat ANONIM untuk
  * driver (leaderboard & rata-rata). Peran driver + admin saja; buyer/
  * merchant -> 403. Tidak ada userId/saldo/detail order di respons. */
 public function driverAggregates(){return $this->wrap(function(){
  $a=$this->actor();ZetaStore::require($a!==null,'Silakan masuk.',401);
  ZetaStore::require(in_array($a['role']??'', ['driver','admin'], true),'Hanya driver atau admin.',403);
  return ['success'=>true,...$this->store()->driverAggregates($a)];
 });}
 /** v2.6.18 fix: POST /api/broadcast — HANYA admin. Membuat satu
  * notification per pengguna target (pola notify() yang sudah ada).
  * Body: {audience: "all"|"buyer"|"merchant"|"driver", title, message}. */
 public function broadcast(){return $this->wrap(function(){
  $a=$this->actor();ZetaStore::require($a!==null,'Silakan masuk.',401);
  ZetaStore::require(ZetaStore::admin($a),'Hanya admin.',403);
  $b=$this->body();$aud=$b['audience']??'';$title=trim((string)($b['title']??''));$msg=trim((string)($b['message']??''));
  ZetaStore::require(in_array($aud,['all','buyer','merchant','driver'],true),'Penerima tidak valid.',422);
  ZetaStore::require(mb_strlen($title)>=1&&mb_strlen($title)<=200,'Judul 1-200 karakter.',422);
  ZetaStore::require(mb_strlen($msg)>=1&&mb_strlen($msg)<=1000,'Pesan 1-1000 karakter.',422);
  $st=$this->store();$targets=[];
  foreach($st->users() as $u){if($aud==='all'||($u['role']??'')===$aud)$targets[]=$u['id'];}
  ZetaStore::require(count($targets)>0,'Tidak ada penerima untuk audience ini.',422);
  $st->notify($targets,'broadcast',$title,$msg);
  return ['success'=>true,'terkirim'=>count($targets),'audience'=>$aud];
 },true);}
 public function bootstrap(){return $this->wrap(function(){$st=$this->store();$st->expireUnpaidOrders();$st->dispatchSimulatedOrders();return [...$st->snapshot($this->actor()),'csrf'=>$this->token(),'demo'=>$this->demo()];});}
 // Hash dummy agar login dengan identifier tak dikenal memakan waktu yang
 // sama dengan login yang identifier-nya cocok (mencegah enumerasi akun).
 private const DUMMY_HASH='$2y$10$2PKr6htqLvG2WrHlL4kj..utZ2/n9LrleUi4mbF/LqGg7rWO6Ca9G';
 private function throttle(string $key,int $capacity,int $seconds,int $cost=1):bool{return service('throttler')->check($key,$capacity,$seconds,$cost);}
 public function login(){return $this->wrap(function(){
  $b=$this->body();$identifier=strtolower(trim($b['identifier']??''));$pw=$b['password']??'';$match=null;
  // Rate limit per IP di sisi server (bukan per sesi): hapus cookie tidak memberi jatah baru.
  // Bucket kedua per AKUN (LOW-9): penyerang dari banyak IP tetap dibatasi
  // untuk satu identifier yang sama; kapasitas 10/60 sama seperti bucket IP,
  // jadi salah ketik sekali-dua kali tidak memblokir pengguna normal.
  $key='zeta-login-'.md5($this->request->getIPAddress());
  $acctKey='zeta-login-acct-'.md5($identifier);
  ZetaStore::require($this->throttle($key,10,60,0),'Terlalu banyak percobaan. Tunggu satu menit.',403);
  ZetaStore::require($this->throttle($acctKey,10,60,0),'Terlalu banyak percobaan. Tunggu satu menit.',403);
  foreach($this->store()->users() as $u)if(strtolower($u['email'])===$identifier||preg_replace('/\D/','',$u['phone'])===$identifier)$match=$this->store()->user($u['id']);
  // Selalu verifikasi (hash dummy bila identifier tak dikenal) agar waktu respons seragam.
  $ok=password_verify($pw,$match['password_hash']??self::DUMMY_HASH);
  if(!$match||!$ok){$this->throttle($key,10,60,1);$this->throttle($acctKey,10,60,1);try{$this->store()->logLoginAttempt($identifier,$this->request->getIPAddress(),$match?'password_salah':'akun_tidak_ditemukan');}catch(\Throwable){}throw new \RuntimeException('Email/telepon atau kata sandi tidak cocok.',401);}
  service('throttler')->remove($key);service('throttler')->remove($acctKey);
  $profile=json_decode($match['profile'],true);
  ZetaStore::require(($profile['accountStatus']??'aktif')==='aktif','Akun Anda '.(($profile['accountStatus']??'')==='diblokir'?'diblokir':'ditangguhkan').'. Hubungi admin ZETA.',403);
  session()->regenerate(true);session()->set('zeta_user',$match['id']);session()->remove('zeta_attempts');session()->set('zeta_csrf',bin2hex(random_bytes(32)));
  return ['success'=>true,'user'=>ZetaStore::sanitizeProfile($profile)];
 },true);}
 public function switchDemo(){return $this->wrap(function(){ZetaStore::require($this->demo(),'Ganti akun hanya tersedia di komputer lokal.');$u=$this->store()->user($this->body()['id']??'');ZetaStore::require($u!==null,'Akun tidak ditemukan.',422);session()->regenerate(true);session()->set('zeta_user',$u['id']);return ['success'=>true,'user'=>ZetaStore::sanitizeProfile(json_decode($u['profile'],true))];},true);}
 public function logout(){return $this->wrap(function(){session()->remove('zeta_user');session()->regenerate(true);return ['success'=>true];},true);}
 public function register(){return $this->wrap(function(){
  $b=$this->body();ZetaStore::require($this->throttle('zeta-register-'.md5($this->request->getIPAddress()),5,60,1),'Terlalu banyak pendaftaran. Tunggu satu menit.',403);
  ZetaStore::require(in_array($b['role']??'',['buyer','merchant','driver']),'Peran pendaftaran tidak valid.',422);ZetaStore::require(($b['agreeTerms']??false)&&strlen($b['password']??'')>=8&&($b['password']??'')===($b['confirmPassword']??''),'Persetujuan atau kata sandi tidak valid.',422);
  $p=['id'=>'user-'.bin2hex(random_bytes(10)),'name'=>trim($b['name']??''),'email'=>strtolower(trim($b['email']??'')),'phone'=>$b['phone']??'','role'=>$b['role'],'avatarInitials'=>strtoupper(mb_substr($b['name']??'',0,2,'UTF-8')),'membershipTier'=>'Member Baru','zetaPayBalance'=>100000,'zetaPoints'=>500,'isVerified'=>false,'createdAt'=>gmdate('c'),'registeredIp'=>$this->request->getIPAddress(),'registeredDevice'=>mb_substr($this->request->getHeaderLine('User-Agent'),0,200),'storeName'=>$b['storeName']??'','vehicleInfo'=>$b['vehicleInfo']??''];
  if($p['role']==='merchant'){$p['storeId']=$p['id'];$p['storeType']=in_array($b['storeType']??'',['food','retail'])?$b['storeType']:'food';ZetaStore::require(strlen($p['storeName'])>=3,'Nama toko minimal 3 karakter.',422);}
  $this->validateProfile($p);$this->store()->saveUser($p,password_hash($b['password'],PASSWORD_DEFAULT));session()->regenerate(true);session()->set('zeta_csrf',bin2hex(random_bytes(32)));$this->store()->seedStore($p);session()->set('zeta_user',$p['id']);return ['success'=>true,'user'=>ZetaStore::sanitizeProfile($p)];
 },true);}
 /** POST /api/reset-password — dinonaktifkan di salinan publik.
  * Reset kata sandi yang aman memerlukan verifikasi kepemilikan email
  * (token sekali pakai yang dikirim ke email pemilik akun), jadi endpoint
  * ini sengaja tidak melakukan reset apa pun di salinan publik ini. */
 public function resetPassword(){return $this->wrap(function(){
  ZetaStore::require(false,'Reset kata sandi tidak tersedia di salinan publik. Verifikasi email diperlukan.',501);
 },true);}
 private function validateProfile(array $p):void {ZetaStore::require(mb_strlen($p['name'])>=3&&filter_var($p['email'],FILTER_VALIDATE_EMAIL)&&preg_match('/^[0-9+ ()-]{9,20}$/',$p['phone']),'Nama, email atau nomor telepon tidak valid.',422);foreach($this->store()->users() as $u)if($u['id']!==$p['id'])ZetaStore::require(strtolower($u['email'])!==strtolower($p['email'])&&preg_replace('/\D/','',$u['phone'])!==preg_replace('/\D/','',$p['phone']),'Nama, email atau nomor telepon tidak valid.',422);}
 public function account(){return $this->wrap(function(){
  $a=$this->actor();ZetaStore::require($a!==null,'Silakan masuk.',401);$b=$this->body();$id=$b['id']??$a['id'];ZetaStore::require(ZetaStore::admin($a)||$id===$a['id']);$row=$this->store()->user($id);ZetaStore::require($row!==null,'Akun tidak ditemukan.',422);$p=json_decode($row['profile'],true);$u=$b['updates']??[];
  // R-2 (16 Nov 2026): email/telepon adalah identitas login — catat nilai
  // lama SEBELUM updates diterapkan; bila berubah, non-admin wajib
  // verifikasi ulang dengan kata sandi saat ini (dicek di bawah).
  $oldEmail=strtolower((string)($p['email']??''));$oldPhone=preg_replace('/\D/','',(string)($p['phone']??''));
  foreach(['name','email','phone','avatarUrl','address','bio','storeName','vehicleInfo','storeType'] as $f)if(isset($u[$f]))$p[$f]=$u[$f];
  // A4/A9/A17-A22/A23/A24: field profil Fase 4 (boleh null/false — pakai array_key_exists).
  foreach(['storeOpen','storeBanner','storeLogo','storeDescription','storeHours','storeAnnouncement','storeCategories','salesTargetMonthly','shippingSubsidyActive','vehicleType','vehiclePlate','vehicleModel','servicePreferences','workZones','onlineSchedule','emergencyContact','targetOrdersMonthly','targetEarningsMonthly','bankName','bankAccountHolder','bankAccountNumber'] as $f)if(array_key_exists($f,$u))$p[$f]=$u[$f];
  if(array_key_exists('accountStatus',$u)){ZetaStore::require(ZetaStore::admin($a),'Hanya admin yang dapat mengubah status akun.',403);ZetaStore::require(in_array($u['accountStatus'],ZetaStore::ACCOUNT_STATUSES,true),'Status akun tidak valid.',422);$p['accountStatus']=$u['accountStatus'];}
  if(isset($p['storeOpen']))ZetaStore::require(is_bool($p['storeOpen']),'Status buka/tutup toko tidak valid.',422);
  if(isset($p['storeCategories']))ZetaStore::require(is_array($p['storeCategories']),'Kategori toko tidak valid.',422);
  if(isset($p['vehicleType']))ZetaStore::require(in_array($p['vehicleType'],['motor','car']),'Jenis kendaraan tidak valid.',422);
  if(isset($p['servicePreferences']))ZetaStore::require(is_array($p['servicePreferences']),'Preferensi layanan tidak valid.',422);
  if(isset($p['workZones']))ZetaStore::require(is_array($p['workZones']),'Zona kerja tidak valid.',422);
  foreach(['salesTargetMonthly','targetOrdersMonthly','targetEarningsMonthly'] as $f)if(isset($p[$f]))ZetaStore::require(is_int($p[$f])&&$p[$f]>=0,'Target tidak valid.',422);
  $this->store()->image($p['storeBanner']??null);$this->store()->image($p['storeLogo']??null);
  $this->validateProfile($p);$this->store()->image($p['avatarUrl']??null);if(isset($p['storeType']))ZetaStore::require(in_array($p['storeType'],['food','retail']),'Jenis toko tidak valid.',422);
  // R-2: email/telepon berubah + aktor bukan admin -> wajib kata sandi
  // saat ini yang benar. Tanpa ini satu request bisa mengganti email +
  // telepon + kata sandi sekaligus dan mengunci pemilik asli (T-3).
  // Alamat/bio/nama tanpa verifikasi ulang tetap boleh. Admin yang
  // mengubah akun orang lain dibebaskan (by-design, tercatat di audit).
  if(!ZetaStore::admin($a)){ $newEmail=strtolower((string)($p['email']??'')); $newPhone=preg_replace('/\D/','',(string)($p['phone']??'')); if($newEmail!==$oldEmail||$newPhone!==$oldPhone) ZetaStore::require(password_verify($u['currentPassword']??'',$row['password_hash']),'Kata sandi saat ini salah — diperlukan untuk mengubah email atau nomor telepon.',422); }
  $hash=null;if(!empty($u['password'])){ZetaStore::require(strlen($u['password'])>=8&&(ZetaStore::admin($a)||password_verify($u['currentPassword']??'',$row['password_hash'])),'Password lama salah atau password baru kurang dari 8 karakter.',422);$hash=password_hash($u['password'],PASSWORD_DEFAULT);}
  $p['avatarInitials']=strtoupper(mb_substr($p['name'],0,2,'UTF-8'));$this->store()->saveUser($p,$hash);$this->store()->seedStore($p);$this->store()->audit($a['id'],'ubah-akun',$id);return ['success'=>true,'user'=>ZetaStore::sanitizeProfile($p)];
 },true);}
 // shortcut: top-up simulasi, saldo bertambah tanpa pembayaran nyata; upgrade saat ada gateway.
 // Batas demo (diubah v2.6.14 atas perintah fakhri — batas Rp100.000/panggilan
 // dan Rp500.000/hari dari v2.6.12 dicabut karena janggal buat demo): maks
 // Rp10.000.000 per panggilan dan saldo tidak boleh melewati Rp10.000.000.
 // Throttle 30/menit yang sudah ada dipertahankan.
 public function topup(){return $this->wrap(function(){
  $a=$this->actor();ZetaStore::require($a!==null,'Silakan masuk.',401);ZetaStore::require($this->throttle('zeta-topup-'.$a['id'],30,60,1),'Terlalu banyak top-up. Tunggu sebentar.',403);$b=$this->body();ZetaStore::require(ZetaStore::admin($a)||($b['id']??'')===$a['id']);$row=$this->store()->user($b['id']);ZetaStore::require($row!==null,'Akun tidak ditemukan.',422);
  $store=$this->store();$maxCall=(int)$store->setting('topupMaxPerCall',10000000);$maxBal=(int)$store->setting('topupMaxBalance',10000000);
  $amount=$b['amount']??0;ZetaStore::require(is_numeric($amount)&&$amount>0&&$amount<=$maxCall,'Jumlah tidak valid.',422);$amount=(int)$amount;
  // Batas saldo (v2.6.14): top-up ditolak bila membuat saldo melewati Rp10.000.000.
  $p=json_decode($row['profile'],true);$room=$maxBal-((int)($p['zetaPayBalance']??0));
  ZetaStore::require($amount<=$room,$room<=0?'Saldo sudah mencapai batas maksimal Rp'.number_format($maxBal,0,',','.').'.':'Saldo maksimal Rp'.number_format($maxBal,0,',','.').'. Sisa ruang Rp'.number_format($room,0,',','.').'.',422);
  $p['zetaPayBalance']+=$amount;$store->saveUser($p);$store->walletTx($b['id'],'topup',$amount,null,'Top-up ZetaPay');$store->notify([$b['id']],'topup','Top-up berhasil','Top-up Rp'.number_format($amount,0,',','.').' masuk ke saldo ZetaPay Anda.',null);$store->audit($a['id'],'topup',$b['id']);return ['success'=>true,'user'=>ZetaStore::sanitizeProfile($p)];
 },true);}
 public function pay(){return $this->wrap(function(){
  // Endpoint bayar baru (HIGH-3): client TIDAK BOLEH lagi mengubah
  // paymentState/escrow lewat patch; pembayaran hanya lewat sini, dan
  // logika bisnisnya ada di ZetaStore::payOrder().
  $a=$this->actor();ZetaStore::require($a!==null,'Silakan masuk.',401);
  $b=$this->body();$orderId=(string)($b['orderId']??'');$method=(string)($b['paymentMethod']??'');
  $voucherId=isset($b['voucherId'])&&$b['voucherId']!==''?(string)$b['voucherId']:null;
  ZetaStore::require($orderId!=='','Pesanan tidak valid.',422);
  ZetaStore::require(in_array($method,['qris','transfer','cod','zetapay'],true),'Metode pembayaran tidak valid.',422);
  $order=$this->store()->payOrder($a,$orderId,$method,$voucherId);
  return ['success'=>true,'order'=>$order,...$this->store()->snapshot($this->actor())];
 },true);}
 public function manualPayout(){return $this->wrap(function(){
  // Payout manual admin (8 Des 2026): cairkan paksa payout pesanan selesai
  // yang macet — memakai logika kredit server yang sama (ZetaStore::manualPayout).
  $a=$this->actor();ZetaStore::require($a!==null&&ZetaStore::admin($a),'Hanya admin.',403);
  $b=$this->body();$orderId=(string)($b['orderId']??'');$kind=(string)($b['kind']??'');
  $r=$this->store()->manualPayout($a,$orderId,$kind);$st=$this->store();
  return ['success'=>true,'payout'=>$r,...$st->dashboardSnapshot($a,'admin'),'dashboardRole'=>'admin'];
 },true);}
 public function patch(){return $this->wrap(function(){
  $a=$this->actor();ZetaStore::require($a!==null,'Silakan masuk sebelum menyimpan.',401);$b=$this->body();$changes=$b['changes']??[];ZetaStore::require(is_array($changes),'Perubahan tidak valid.',422);
  // v2.6.18: kunci dashboard divalidasi SEBELUM patch() dieksekusi — peran
  // yang tidak cocok tidak boleh mengubah data apa pun lewat jalur ini.
  $dash=$b['dashboard']??null;$role=null;
  if($dash!==null){
   $map=['admin'=>'admin','toko'=>'merchant','toko-makanan'=>'merchant','driver'=>'driver'];
   ZetaStore::require(isset($map[$dash]),'Dashboard tidak valid.',422);
   $role=$map[$dash];
   ZetaStore::require(($a['role']??'')===$role,'Peran tidak cocok dengan dashboard.',403);
  }
  $st=$this->store();$st->patch($a,$changes);
  // R5: order() di ZetaStore tidak memberi notifikasi saat pesanan BARU dibuat
  // (notifikasi lain — batal, kedaluwarsa, retur, ganti status, driver
  // ditugaskan — sudah ada di sana). Beri tahu pemilik toko (market/food)
  // lewat notify() yang sudah ada, sekali per pesanan baru. Ride/car/send
  // belum punya driver saat dibuat, jadi tidak ada penerima di sini.
  // v2.6.20 notifikasi: pesanan baru juga diberitahukan ke semua admin
  // (satu per pesanan, sama seperti pemilik toko — pesanan pecah
  // multi-toko tampil terpisah di daftar pesanan admin).
  $admins=array_values(array_map(fn($u)=>$u['id'],array_filter($st->users(),fn($u)=>($u['role']??'')==='admin')));
  foreach($changes as $c){
   if(($c['key']??'')!=='zeta-orders-v2'||($c['before']??null)!==null||!is_array($c['after']??null))continue;
   $n=$c['after'];
   // v2.6: pesanan market multi-toko dipecah server menjadi saudara-saudara
   // (groupId sama). Beri tahu tiap pemilik toko dengan kode/id pesanan
   // MILIKNYA — kalau memakai kode order utama, pemilik toko saudara
   // menerima notifikasi untuk kode yang tidak ada di daftar pesanannya.
   $created=$st->get('zeta-orders-v2',(string)($n['id']??''));
   $targets=($created&&!empty($created['groupId']))?array_values(array_filter($st->all('zeta-orders-v2'),fn($o)=>($o['groupId']??'')===$created['groupId'])):[$n];
   foreach($targets as $t){$owners=array_values(array_map(fn($u)=>$u['id'],array_filter($st->users(),fn($u)=>in_array($u['storeId']??'',$t['storeIds']??[],true))));if(!$owners)continue;$code=$t['code']??'';$st->notify($owners,'order','Pesanan baru'.($code?' '.$code:''),'Pesanan baru dari '.($t['customerName']??$n['customerName']??'pembeli').' menunggu konfirmasi Anda.',$t['id']??null);}
   foreach($targets as $t){$code=$t['code']??'';$st->notify($admins,'order','Pesanan baru'.($code?' '.$code:''),'Pesanan baru dari '.($t['customerName']??$n['customerName']??'pembeli').' ('.($t['type']??'pesanan').').',$t['id']??null);}
  }
  // v2.6.18: patch yang dikirim dari dashboard (body.dashboard =
  // 'admin'|'toko'|'toko-makanan'|'driver') WAJIB dibalas dengan snapshot TERFILTER yang
  // sama — snapshot() mentah akan membocorkan akun lain & pool order ke
  // browser merchant/driver. Tanpa kunci dashboard, perilaku user app
  // tidak berubah.
  if($dash!==null){
   return ['success'=>true,...$st->dashboardSnapshot($a,$role),'dashboardRole'=>$role];
  }
  return ['success'=>true,...$st->snapshot($this->actor())];
 },true);}
 public function audit(){return $this->wrap(function(){$a=$this->actor();ZetaStore::require($a!==null&&ZetaStore::admin($a),'Hanya admin.',403);
  $page=max(1,(int)($this->request->getVar('page')??1));$limit=min(200,max(1,(int)($this->request->getVar('limit')??50)));
  $st=$this->store();$total=$st->auditCount();$offset=($page-1)*$limit;
  return ['success'=>true,'events'=>$st->auditLogPage($limit,$offset),'page'=>$page,'limit'=>$limit,'total'=>$total,'totalPages'=>max(1,(int)ceil($total/$limit))];
 });}
 /** B6: baca pengaturan platform (login saja; nilainya non-sensitif). */
 public function settings(){return $this->wrap(function(){ZetaStore::require($this->actor()!==null,'Silakan masuk.',401);return ['success'=>true,'settings'=>$this->store()->settingsMap()];});}
 /** B6: ubah pengaturan platform (admin saja). */
 public function saveSettings(){return $this->wrap(function(){$a=$this->actor();ZetaStore::require($a!==null,'Silakan masuk.',401);$kv=$this->body()['settings']??null;ZetaStore::require(is_array($kv),'Pengaturan tidak valid.',422);$this->store()->saveSettings($a,$kv);return ['success'=>true,'settings'=>$this->store()->settingsMap()];},true);}
 /** B3: kesehatan layanan (publik, tanpa data sensitif). */
 public function health(){return $this->wrap(function(){$st=$this->store();$counts=[];foreach(ZetaStore::KEYS as $k)$counts[$k]=count($st->all($k));$path=WRITEPATH.'zeta.sqlite';return ['success'=>true,'status'=>'ok','app'=>'ZETA','version'=>ZetaStore::VERSION,'time'=>gmdate('c'),'users'=>count($st->users()),'collections'=>$counts,'auditEvents'=>$st->auditCount(),'dbSizeBytes'=>is_file($path)?filesize($path):0];});}
 /** B4: backup JSON (admin saja): semua koleksi + audit + profil tersanitasi. */
 public function backup(){return $this->wrap(function(){$a=$this->actor();ZetaStore::require($a!==null&&ZetaStore::admin($a),'Hanya admin.',403);$st=$this->store();$data=[];foreach(ZetaStore::KEYS as $k)$data[$k]=array_values($st->all($k));$users=array_map(fn($u)=>ZetaStore::sanitizeProfile($u),$st->users());return ['success'=>true,'generatedAt'=>gmdate('c'),'version'=>ZetaStore::VERSION,'users'=>$users,'auditEvents'=>$st->auditLog(100000),'data'=>$data];},true);}
 /** B5: upload file. Batas 5 MB; jenis JPG/PNG/PDF. Produk -> public/images/
  * (disalin juga ke frontend/public/images/ sebagai sumber build); jenis
  * lain -> writable/uploads/ (hanya pemilik/admin lewat GET /uploads/<nama>).
  * Nama file acak yang aman; permission 0644. */
 public function upload(){return $this->wrap(function(){
  $a=$this->actor();ZetaStore::require($a!==null,'Silakan masuk.',401);
  $kind=(string)($this->request->getVar('kind')??'product');
  ZetaStore::require(in_array($kind,['product','delivery-proof','driver-doc','avatar'],true),'Jenis upload tidak valid.',422);
  $f=$this->request->getFile('file');
  ZetaStore::require($f!==null&&$f->isValid(),'File tidak valid.',422);
  ZetaStore::require($f->getSize()<=5*1024*1024,'File maksimal 5 MB.',422);
  $ext=strtolower($f->getExtension());
  ZetaStore::require(in_array($ext,['jpg','jpeg','png','pdf'],true),'Jenis file hanya JPG, PNG, atau PDF.',422);
  ZetaStore::require(in_array($f->getMimeType(),['image/jpeg','image/png','application/pdf'],true),'Jenis file tidak valid.',422);
  if($ext!=='pdf')ZetaStore::require(@getimagesize($f->getTempName())!==false,'Isi gambar tidak valid.',422);
  $name='upl-'.$kind.'-'.bin2hex(random_bytes(12)).'.'.$ext;
  if($kind==='product'){
   $f->move(FCPATH.'images/',$name);chmod(FCPATH.'images/'.$name,0644);
   $src=APPPATH.'../frontend/public/images/';if(is_dir($src)){copy(FCPATH.'images/'.$name,$src.$name);chmod($src.$name,0644);}
   $url='/images/'.$name;
  }else{
   $f->move(WRITEPATH.'uploads/',$name);chmod(WRITEPATH.'uploads/'.$name,0644);
   $this->store()->put('zeta-uploads-v1',$name,['id'=>$name,'userId'=>$a['id'],'kind'=>$kind,'originalName'=>$f->getClientName(),'size'=>$f->getSize(),'createdAt'=>gmdate('c')]);
   $url='/uploads/'.$name;
  }
  return ['success'=>true,'url'=>$url,'fileName'=>$name,'size'=>$f->getSize()];
 },true);}
 /** Sajikan file upload non-produk (writable/uploads) hanya untuk pemilik/admin. */
 public function file(string $name=''){
  $a=$this->actor();
  if($a===null)return $this->response->setStatusCode(401)->setJSON(['success'=>false,'error'=>'Silakan masuk.']);
  if(!preg_match('/^upl-[a-z\-]+-[0-9a-f]+\.(jpg|jpeg|png|pdf)$/',$name))return $this->response->setStatusCode(404)->setJSON(['success'=>false,'error'=>'File tidak ditemukan.']);
  $path=WRITEPATH.'uploads/'.$name;
  if(!is_file($path))return $this->response->setStatusCode(404)->setJSON(['success'=>false,'error'=>'File tidak ditemukan.']);
  $reg=$this->store()->get('zeta-uploads-v1',$name);
  if($reg===null)return $this->response->setStatusCode(404)->setJSON(['success'=>false,'error'=>'File tidak ditemukan.']);
  if(!ZetaStore::admin($a)&&($reg['userId']??'')!==$a['id'])return $this->response->setStatusCode(403)->setJSON(['success'=>false,'error'=>'Bukan file Anda.']);
  $mime=match(strtolower(pathinfo($name,PATHINFO_EXTENSION))){'pdf'=>'application/pdf','png'=>'image/png',default=>'image/jpeg'};
  return $this->response->setHeader('Content-Type',$mime)->setHeader('Content-Disposition','inline; filename="'.$name.'"')->setBody(file_get_contents($path));
 }
 /** A5: catat pencarian (server-side). Boleh tamu; dibatasi 60/menit per IP. */
 public function searchLog(){return $this->wrap(function(){
  $b=$this->body();$q=trim((string)($b['query']??''));
  ZetaStore::require(mb_strlen($q)>=1&&mb_strlen($q)<=100,'Pencarian 1-100 karakter.',422);
  ZetaStore::require($this->throttle('zeta-search-'.md5($this->request->getIPAddress()),60,60,1),'Terlalu banyak pencarian.',403);
  $a=$this->actor();$id='sl-'.bin2hex(random_bytes(8));
  $this->store()->put('zeta-search-log-v1',$id,['id'=>$id,'userId'=>$a['id']??null,'query'=>$q,'createdAt'=>gmdate('c')]);
  return ['success'=>true,'id'=>$id];
 },true);}
 // Proxy geocoder: browser memanggil server sendiri (/api/geocode), server
 // yang memanggil Photon. Ini menghindari kegagalan langsung dari perangkat
 // pengguna (Photon lambat/tidak terjangkau dari jaringan tertentu) — penyebab
 // pencarian selalu menampilkan "belum tersedia". Hasil di-cache 1 jam.
 // Frontend tetap punya fallback lokal + Photon langsung bila proxy gagal.
 public function geocode(){
  $q=trim((string)$this->request->getVar('q'));
  if(mb_strlen($q)<3||mb_strlen($q)>100)return $this->response->setStatusCode(422)->setJSON(['success'=>false,'error'=>'Ketik minimal 3 karakter.']);
  if(!$this->throttle('zeta-geocode-'.md5($this->request->getIPAddress()),30,60,1))return $this->response->setStatusCode(429)->setJSON(['success'=>false,'error'=>'Terlalu banyak pencarian. Tunggu sebentar.']);
  $key='zeta-geocode-'.md5(mb_strtolower($q));
  try{$cached=cache()->get($key);if(is_array($cached))return $this->response->setJSON(['success'=>true,'features'=>$cached]);}catch(\Throwable){}
  $base=rtrim((string)(env('zeta.geocoder_url')?:'https://photon.komoot.io/api/'),'/').'/';
  $url=$base.'?'.http_build_query(['q'=>$q,'countrycode'=>'ID','limit'=>8]);
  $headers=['Accept: application/json','User-Agent: ZetaApp/1.0 (geocoder-proxy)'];
  $body=null;
  if(function_exists('curl_init')){
   $ch=curl_init($url);
   curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>6,CURLOPT_CONNECTTIMEOUT=>4,CURLOPT_HTTPHEADER=>$headers]);
   $body=curl_exec($ch);$code=(int)curl_getinfo($ch,CURLINFO_RESPONSE_CODE);curl_close($ch);
   if($body===false||$code!==200)$body=null;
  }
  if($body===null){
   $ctx=stream_context_create(['http'=>['method'=>'GET','timeout'=>6,'header'=>implode("\r\n",$headers)."\r\n"]]);
   $body=@file_get_contents($url,false,$ctx);
   if($body===false)$body=null;
  }
  if($body===null||$body===''){log_message('error','Zeta geocode: upstream Photon gagal untuk q='.$q);return $this->response->setStatusCode(502)->setJSON(['success'=>false,'error'=>'Pencarian online tidak tersedia.']);}
  $data=json_decode($body,true);
  if(!is_array($data)||!isset($data['features'])||!is_array($data['features'])){log_message('error','Zeta geocode: respons Photon tidak valid untuk q='.$q);return $this->response->setStatusCode(502)->setJSON(['success'=>false,'error'=>'Pencarian online tidak tersedia.']);}
  try{cache()->save($key,$data['features'],3600);}catch(\Throwable){}
  return $this->response->setJSON(['success'=>true,'features'=>$data['features']]);
 }
}
