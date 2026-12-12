<?php
namespace App\Models;
use PDO;
use RuntimeException;
/** Repository transaksional; tidak menyimpan password dalam payload publik. */
class ZetaStore {
 public PDO $db;
 public const MAPS=['zeta-carts-v2','zeta-food-carts-v1','zeta-chat-read-v1','zeta-driver-availability-v2','zeta-delivery-locations-v1','zeta-wishlist-v1'];
 public const VERSION='2.6.24';
 public const KEYS=['zeta-food-v2','zeta-products-v2','zeta-drivers-v2','zeta-orders-v2','zeta-tickets-v2','zeta-vouchers-v2','zeta-conversations-v2','zeta-notifications-v2','zeta-returns-v2','zeta-wallet-tx-v2','zeta-flash-sale-v1','zeta-delivery-issues-v1','zeta-bundles-v1','zeta-driver-docs-v1','zeta-withdrawals-v1','zeta-search-log-v1','zeta-login-attempts-v1','zeta-settings-v1','zeta-uploads-v1',...self::MAPS];
 public const RETURN_REASONS=['Barang rusak/cacat','Barang tidak sesuai deskripsi','Barang salah kirim','Ukuran/varian salah','Berubah pikiran'];
 /** Status akun di profil users (A4). Default 'aktif'; hanya admin pusat yang boleh mengubah. */
 public const ACCOUNT_STATUSES=['aktif','ditangguhkan','diblokir'];
 /** Jenis laporan masalah pengiriman (A14). */
 public const ISSUE_TYPES=['alamat_salah','penerima_tidak_ada','barang_rusak','kendaraan_mogok','cuaca','lainnya'];
 /** Nilai default koleksi zeta-settings-v1 (B6). null = BELUM DIATUR oleh fakhri.
  * commissionPercent WAJIB 0 — komisi tetap 0%; incentiveActive false = insentif belum aktif. */
 public const SETTING_DEFAULTS=['targetGmvMonthly'=>null,'topupMaxPerCall'=>10000000,'topupMaxBalance'=>10000000,'slaPrepareMinutes'=>30,'slaDeliverMinutes'=>60,'withdrawalMinAmount'=>50000,'withdrawalFee'=>0,'withdrawalMode'=>'manual','withdrawalAutoMax'=>3000000,'driverMinFee'=>8000,'incentiveActive'=>false,'incentiveMinOrders'=>null,'incentiveBonusAmount'=>null,'commissionPercent'=>0];
 /** Batas waktu bayar: pesanan pending yang belum dibayar >30 menit dibatalkan otomatis (lihat expireUnpaidOrders()). */
 public const PAYMENT_DEADLINE_MINUTES=30;
 /** Simulasi kurir: jeda tiap langkah kurir otomatis (detik) sebelum sapuan
  * dispatch memajukan pesanan driver_assigned -> driver_arrived ->
  * in_transit. Berhenti di in_transit: penyelesaian tetap menunggu
  * konfirmasi terima pembeli. */
 public const SIM_DRIVER_STEP_SECONDS=120;
 /** Simulasi kurir: pesanan driverAutoAssigned yang macet di in_transit
  * lebih lama dari ini diselesaikan otomatis oleh sapuan dispatch
  * (beserta efek samping penyelesaian: cashback + payout), supaya
  * drivernya bebas di-match lagi. Penyelesaian oleh pembeli (konfirmasi
  * terima) tetap berlaku untuk pesanan nyata maupun simulasi yang belum
  * kedaluwarsa. */
 public const SIM_IN_TRANSIT_TIMEOUT_SECONDS=1800;
 /** Tabel transisi status yang sah, per tipe. Berlaku untuk semua peran termasuk admin (admin hanya bebas membatalkan dari status non-final mana pun, yang sudah ada di tabel). Status final (completed/cancelled) tidak punya transisi keluar. */
 public const TRANSITIONS=[
  'market'=>['pending'=>['seller_confirmed','driver_assigned','cancelled'],'seller_confirmed'=>['packed','cancelled'],'packed'=>['driver_assigned','cancelled'],'driver_assigned'=>['driver_arrived','cancelled'],'driver_arrived'=>['in_transit','cancelled'],'in_transit'=>['completed','cancelled']],
  'food'=>['pending'=>['kitchen_preparing','driver_assigned','cancelled'],'kitchen_preparing'=>['food_ready','cancelled'],'food_ready'=>['driver_assigned','cancelled'],'driver_assigned'=>['driver_arrived','cancelled'],'driver_arrived'=>['in_transit','cancelled'],'in_transit'=>['completed','cancelled']],
  'ride'=>['pending'=>['driver_assigned','cancelled'],'driver_assigned'=>['driver_arrived','cancelled'],'driver_arrived'=>['in_transit','cancelled'],'in_transit'=>['completed','cancelled']],
  'car'=>['pending'=>['driver_assigned','cancelled'],'driver_assigned'=>['driver_arrived','cancelled'],'driver_arrived'=>['in_transit','cancelled'],'in_transit'=>['completed','cancelled']],
  'send'=>['pending'=>['driver_assigned','cancelled'],'driver_assigned'=>['driver_arrived','cancelled'],'driver_arrived'=>['in_transit','cancelled'],'in_transit'=>['completed','cancelled']],
 ];
 public function __construct(?string $path=null) {
  $this->db=new PDO('sqlite:'.($path??WRITEPATH.'zeta.sqlite'));$this->db->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);
  $this->db->exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
  $this->migrateProfiles();
 }
 private static bool $migrated=false;
 /** Migrasi ringan sekali per proses: lengkapi field profil yang belum ada
  * (A3/A4/A9/A17-A22/A23/A24) pada user lama + seed pengaturan default (B6).
  * Idempotent; gagal migrasi tidak boleh mematikan request. */
 public function migrateProfiles():void {
  if(self::$migrated)return; self::$migrated=true;
  try {
   foreach($this->users() as $u){$f=self::ensureProfileDefaults($u);if($f!==$u)$this->saveUser($f);}
   foreach(self::SETTING_DEFAULTS as $k=>$v)if($this->get('zeta-settings-v1',$k)===null)$this->put('zeta-settings-v1',$k,['id'=>$k,'value'=>$v,'updatedAt'=>gmdate('c')]);
  } catch(\Throwable) {}
 }
 /** Default field profil (Fase 4). Dipakai saveUser() + migrateProfiles():
  * user baru maupun user lama selalu punya field ini. createdAt yang sudah
  * ada (mis. format seed 'Desember 2025') TIDAK ditulis ulang. */
 public static function ensureProfileDefaults(array $p):array {
  $p['createdAt'] ??= gmdate('c');
  $p['accountStatus'] ??= 'aktif';
  if(!in_array($p['accountStatus']??'aktif', self::ACCOUNT_STATUSES, true)) $p['accountStatus']='aktif';
  if(($p['role']??'')==='merchant'){
   $p['storeOpen'] ??= true; $p['storeBanner'] ??= ''; $p['storeLogo'] ??= '';
   $p['storeDescription'] ??= ''; $p['storeHours'] ??= ''; $p['storeAnnouncement'] ??= '';
   $p['storeCategories'] ??= []; $p['salesTargetMonthly'] ??= null; $p['shippingSubsidyActive'] ??= false;
  }
  if(($p['role']??'')==='driver'){
   if(!isset($p['vehicleType'])) $p['vehicleType']=preg_match('/mobil|car|avanza|innova|xenia|brio|ayla/i', $p['vehicleInfo']??'') ? 'car' : 'motor';
   if(!isset($p['vehiclePlate']) || !isset($p['vehicleModel'])){
    $info=trim($p['vehicleInfo']??''); $plate=''; $model=$info;
    if(preg_match('/^(.*?)\s*\(([^)]+)\)\s*$/', $info, $m)){ $model=trim($m[1]); $plate=trim($m[2]); }
    $p['vehiclePlate'] ??= $plate; $p['vehicleModel'] ??= $model;
   }
   $p['servicePreferences'] ??= []; $p['workZones'] ??= []; $p['onlineSchedule'] ??= [];
   $p['emergencyContact'] ??= null; $p['targetOrdersMonthly'] ??= null; $p['targetEarningsMonthly'] ??= null;
  }
  $p['bankName'] ??= ''; $p['bankAccountHolder'] ??= ''; $p['bankAccountNumber'] ??= ''; $p['bankAccountLast4'] ??= '';
  if(!empty($p['bankAccountNumber']) && empty($p['bankAccountLast4'])) $p['bankAccountLast4']=substr(preg_replace('/\D/','',(string)$p['bankAccountNumber']),-4);
  $p['registeredIp'] ??= ''; $p['registeredDevice'] ??= '';
  return $p;
 }
 /** Profil yang boleh dikembalikan ke client: nomor rekening lengkap TIDAK
  * PERNAH keluar — hanya 4 digit terakhir (A24). */
 public static function sanitizeProfile(array $p):array {
  if(!empty($p['bankAccountNumber'])) $p['bankAccountLast4']=substr(preg_replace('/\D/','',(string)$p['bankAccountNumber']),-4);
  unset($p['bankAccountNumber']);
  return $p;
 }
 /** Toko efektif sebuah voucher: field baru merchantId (A10), fallback ke storeId lama. */
 public static function voucherStoreId(array $v):string { return (string)($v['merchantId']??$v['storeId']??''); }
 /** A1: tambah satu entri riwayat status (server-side). */
 private static function pushHistory(array &$o,string $status):void {
  $h=$o['statusHistory']??[]; if(!is_array($h))$h=[];
  $last=end($h);
  if(($last['status']??null)===$status)return;
  $h[]=['status'=>$status,'at'=>gmdate('c')]; $o['statusHistory']=$h;
 }
 /** Peta pengaturan platform (default digabung di atas nilai tersimpan). */
 public function settingsMap():array {
  $out=[]; foreach(self::SETTING_DEFAULTS as $k=>$v){$row=$this->get('zeta-settings-v1',$k);$out[$k]=$row['value']??$v;}
  return $out;
 }
 public function setting(string $key,mixed $default=null):mixed {
  if(!array_key_exists($key,self::SETTING_DEFAULTS))return $default;
  $row=$this->get('zeta-settings-v1',$key);
  return $row['value']??self::SETTING_DEFAULTS[$key];
 }
 /** Ubah pengaturan (admin saja). commissionPercent WAJIB 0. */
 public function saveSettings(array $a,array $kv):void {
  self::require(self::admin($a),'Hanya admin.',403);
  foreach($kv as $k=>$v){
   self::require(array_key_exists($k,self::SETTING_DEFAULTS),'Pengaturan tidak dikenal: '.$k,422);
   switch($k){
    case 'targetGmvMonthly': case 'incentiveMinOrders': case 'incentiveBonusAmount':
     self::require($v===null||(is_int($v)&&$v>=0),'Nilai pengaturan tidak valid.',422); break;
    case 'topupMaxPerCall': case 'topupMaxBalance':
     self::require(is_int($v)&&$v>=1000&&$v<=100000000,'Nilai pengaturan tidak valid.',422); break;
    case 'slaPrepareMinutes': case 'slaDeliverMinutes':
     self::require(is_int($v)&&$v>=1&&$v<=1440,'Nilai pengaturan tidak valid.',422); break;
    case 'withdrawalMinAmount': case 'withdrawalFee': case 'withdrawalAutoMax': case 'driverMinFee':
     self::require(is_int($v)&&$v>=0,'Nilai pengaturan tidak valid.',422); break;
    case 'withdrawalMode':
     self::require(in_array($v,['auto','manual'],true),'Mode pencairan tidak valid.',422); break;
    case 'incentiveActive':
     self::require(is_bool($v),'Nilai pengaturan tidak valid.',422); break;
    case 'commissionPercent':
     self::require($v===0,'Komisi platform tetap 0%.',422); break;
   }
   $this->put('zeta-settings-v1',$k,['id'=>$k,'value'=>$v,'updatedAt'=>gmdate('c'),'updatedBy'=>$a['id']]);
  }
  $this->audit($a['id'],'ubah:zeta-settings-v1',implode(',',array_keys($kv)));
 }
 /** A6: catat percobaan login gagal (server-side). */
 public function logLoginAttempt(string $identifier,string $ip,string $reason):void {
  $id='lat-'.bin2hex(random_bytes(8));
  $this->put('zeta-login-attempts-v1',$id,['id'=>$id,'identifier'=>mb_substr(strtolower($identifier),0,100),'ip'=>$ip,'reason'=>$reason,'createdAt'=>gmdate('c')]);
 }
 public function auditCount():int { return (int)$this->db->query('SELECT COUNT(*) FROM audit_events')->fetchColumn(); }
 public function auditLogPage(int $limit=50,int $offset=0):array {$s=$this->db->prepare('SELECT id,actor_id,action,target,created_at FROM audit_events ORDER BY id DESC LIMIT ? OFFSET ?');$s->bindValue(1,$limit,PDO::PARAM_INT);$s->bindValue(2,$offset,PDO::PARAM_INT);$s->execute();return $s->fetchAll(PDO::FETCH_ASSOC);}
 public function install():void {
  // Direktori runtime wajib ada sebelum boot: ZIP tidak membawanya
  // (catatan pentest: boot segar gagal CacheException 500 tanpa ini).
  foreach(['cache','session','logs','uploads'] as $d){$dir=WRITEPATH.$d;if(!is_dir($dir))mkdir($dir,0775,true);}
  $this->db->exec(file_get_contents(APPPATH.'Database/schema.sql'));
  if($this->db->query('SELECT COUNT(*) FROM users')->fetchColumn()){self::$migrated=false;$this->migrateProfiles();return;}
  $seed=json_decode(file_get_contents(APPPATH.'Database/zeta-seed.json'),true);
  $today=(new \DateTimeImmutable('now',new \DateTimeZone('Asia/Jakarta')))->format('Y-m-d');
  $this->db->beginTransaction();
  try {foreach($seed['accounts'] as $a){$pw=$a['password'];unset($a['password']);$this->saveUser($a,password_hash($pw,PASSWORD_DEFAULT));}
   foreach($seed['collections'] as $key=>$items)foreach($items as $item){if($key==='zeta-flash-sale-v1'){$item['day']=$today;$item['quotaLeft']=(int)($item['quotaTotal']??0);}$this->put($key,$item['id'],$item);}
   $this->db->commit();
  }catch(\Throwable $e){$this->db->rollBack();throw $e;}
  self::$migrated=false;$this->migrateProfiles();
 }
 public function seedStore(array $a):void {
  // Driver baru (registrasi / ubah profil) mendapat entri roster
  // zeta-drivers-v2 bila belum ada — roster adalah sumber kebenaran
  // verifikasi & plat untuk admin; entri baru berstatus pending.
  if(($a['role']??'')==='driver'){
   if($this->get('zeta-drivers-v2',$a['id'])!==null)return;
   $info=trim($a['vehicleInfo']??'');$plate='Belum diisi';$model=$info;
   if(preg_match('/^(.*?)\s*\(([^)]+)\)\s*$/',$info,$m)){$model=trim($m[1]);$plate=trim($m[2]);}
   $type=preg_match('/mobil|car|avanza|innova|xenia|brio|ayla/i',$info)?'car':'motor';
   $this->put('zeta-drivers-v2',$a['id'],['id'=>$a['id'],'name'=>$a['name'],'email'=>$a['email'],'phone'=>$a['phone'],'vehicleType'=>$type,'vehiclePlate'=>$plate,'vehicleModel'=>$model,'isOnline'=>false,'isVerified'=>false,'rating'=>5,'totalTrips'=>0,'todayEarnings'=>0,'joinedDate'=>'Hari Ini (Menunggu Verifikasi)']);
   return;
  }
  if(($a['role']??'')!=='merchant')return;$key=($a['storeType']??'food')==='food'?'zeta-food-v2':'zeta-products-v2';$owner=$key==='zeta-food-v2'?'restaurantId':'sellerId';$name=$key==='zeta-food-v2'?'restaurantName':'sellerName';
  foreach($this->all($key) as $p)if(($p[$owner]??'')===$a['storeId'])return;
  $seed=json_decode(file_get_contents(APPPATH.'Database/zeta-seed.json'),true)['collections'][$key];
  for($i=0;$i<3;$i++){$p=$seed[$i%count($seed)];$p['id']='demo-'.$a['storeId'].'-'.$a['storeType'].'-'.$i;$p[$owner]=$a['storeId'];$p[$name]=$a['storeName'];$p['stock']=15+$i*5;$this->put($key,$p['id'],$p);}
 }
 public function users():array {return array_map(fn($r)=>json_decode($r['profile'],true),$this->db->query('SELECT profile FROM users ORDER BY rowid')->fetchAll(PDO::FETCH_ASSOC));}
 public function user(string $id):?array {$s=$this->db->prepare('SELECT * FROM users WHERE id=?');$s->execute([$id]);$r=$s->fetch(PDO::FETCH_ASSOC);return $r?:null;}
 public function saveUser(array $p,?string $hash=null):void {
  unset($p['password'],$p['currentPassword']);$p=self::ensureProfileDefaults($p);$old=$this->user($p['id']);
  $s=$this->db->prepare('INSERT INTO users(id,email,phone,password_hash,profile) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET email=excluded.email,phone=excluded.phone,password_hash=excluded.password_hash,profile=excluded.profile');
  $s->execute([$p['id'],strtolower($p['email']),preg_replace('/\D/','',$p['phone']),$hash??$old['password_hash'],json_encode($p,JSON_THROW_ON_ERROR)]);
 }
 public function all(string $key):array {$s=$this->db->prepare('SELECT id,payload FROM records WHERE collection=? ORDER BY rowid DESC');$s->execute([$key]);$out=[];foreach($s->fetchAll(PDO::FETCH_ASSOC) as $r)$out[$r['id']]=json_decode($r['payload'],true);return $out;}
 public function get(string $key,string $id):mixed {return $this->all($key)[$id]??null;}
 public function put(string $key,string $id,mixed $value):void {$s=$this->db->prepare('INSERT INTO records(collection,id,payload) VALUES(?,?,?) ON CONFLICT(collection,id) DO UPDATE SET payload=excluded.payload,version=records.version+1');$s->execute([$key,$id,json_encode($value,JSON_THROW_ON_ERROR)]);}
 public function audit(string $actor,string $action,string $target):void {$s=$this->db->prepare('INSERT INTO audit_events(actor_id,action,target,created_at) VALUES(?,?,?,?)');$s->execute([$actor,$action,$target,gmdate('c')]);}
 public function auditLog(int $limit=50):array {$s=$this->db->prepare('SELECT id,actor_id,action,target,created_at FROM audit_events ORDER BY id DESC LIMIT ?');$s->bindValue(1,$limit,PDO::PARAM_INT);$s->execute();return $s->fetchAll(PDO::FETCH_ASSOC);}
 public static function admin(?array $a):bool{return ($a['role']??'')==='admin';}
 public static function owns(?array $a,array $o):bool {return $a && (self::admin($a)||($o['customerId']??'')===$a['id']||($a['role']==='merchant'&&in_array($a['storeId']??'', $o['storeIds']??[],true))||($a['role']==='driver'&&(($o['driverId']??'')===$a['id']||empty($o['driverId'])&&!in_array($o['status'],['completed','cancelled'])&&($o['paymentState']??'pending')!=='pending')));}
 public function snapshot(?array $a):array {
  $orderStores=[];foreach($this->all('zeta-orders-v2') as $oid=>$oo)$orderStores[$oid]=$oo['storeIds']??[];
  $data=[];foreach(self::KEYS as $k){$items=$this->all($k);$visible=[];foreach($items as $id=>$v){
   $ok=self::admin($a);
   if(in_array($k,['zeta-food-v2','zeta-products-v2']))$ok=($a['role']??'')!=='merchant'||($v['restaurantId']??$v['sellerId']??'')===($a['storeId']??'');
   elseif($k==='zeta-vouchers-v2'){$ok=true;if(!self::admin($a)){$v['savedBy']=array_values(array_intersect($v['savedBy']??[],[$a['id']??'']));$v['usedBy']=array_values(array_intersect($v['usedBy']??[],[$a['id']??'']));}
    // LOW-6: kode voucher hanya untuk pengguna login; tamu (actor null)
    // tetap melihat voucher-nya (diskon toko) tanpa kodenya.
    if($a===null)unset($v['code']);}
   elseif($k==='zeta-orders-v2')$ok=self::owns($a,$v);
   elseif($k==='zeta-conversations-v2')$ok=$ok||($a&&in_array($a['id'],$v['members'],true));
   elseif(in_array($k,self::MAPS))$ok=$ok||$id===($a['id']??'guest');
   elseif($k==='zeta-drivers-v2')$ok=$ok||$id===($a['id']??'');
   elseif($k==='zeta-tickets-v2')$ok=$ok||($a&&($v['userId']??'')===$a['id']);
   elseif($k==='zeta-notifications-v2')$ok=$ok||($a&&($v['userId']??'')===$a['id']);
   elseif($k==='zeta-returns-v2')$ok=$ok||($a&&(($v['buyerId']??'')===$a['id']||($v['sellerId']??'')===($a['storeId']??'')));
   elseif($k==='zeta-wallet-tx-v2')$ok=$ok||($a&&($v['userId']??'')===$a['id']);
   elseif($k==='zeta-delivery-issues-v1')$ok=$ok||($a&&(($a['role']??'')==='driver'&&(($v['reporterId']??'')===$a['id']||($v['driverId']??'')===$a['id'])||($a['role']??'')==='buyer'&&($v['buyerId']??'')===$a['id']||($a['role']??'')==='merchant'&&count(array_intersect($orderStores[$v['orderId']??'']??[],[$a['storeId']??'']))>0));
   elseif($k==='zeta-bundles-v1')$ok=$ok||($a===null||($a['role']??'')==='buyer'||($a&&($v['storeId']??'')===($a['storeId']??'')));
   elseif($k==='zeta-driver-docs-v1')$ok=$ok||($a&&($a['role']??'')==='driver'&&($v['driverId']??'')===$a['id']);
   elseif($k==='zeta-withdrawals-v1')$ok=$ok||($a&&($v['userId']??'')===$a['id']);
   elseif($k==='zeta-search-log-v1')$ok=$ok||($a&&($v['userId']??'')===$a['id']);
   elseif($k==='zeta-login-attempts-v1'){}
   elseif($k==='zeta-settings-v1')$ok=true;
   elseif($k==='zeta-uploads-v1')$ok=$ok||($a&&($v['userId']??'')===$a['id']);
   elseif($k==='zeta-flash-sale-v1')$ok=true;
   if($ok)$visible[$id]=$v;
  }$data[$k]=in_array($k,self::MAPS)?(object)$visible:array_values($visible);}
  $accounts=[];foreach($this->users() as $u){if(!self::admin($a)&&($u['id']!==($a['id']??''))){$u=array_intersect_key($u,array_flip(['id','name','role','avatarInitials','avatarUrl','storeId','storeType','storeName','membershipTier','isVerified']));}else{$u=self::sanitizeProfile($u);}$accounts[]=$u;}
  return ['user'=>$a===null?null:self::sanitizeProfile($a),'accounts'=>$accounts,'data'=>$data];
 }
 /** Peran dashboard dari profil users: admin/merchant/driver. Buyer (dan
  * peran lain) tidak punya dashboard -> null. Satu akun satu peran. */
 public static function dashboardRole(?array $a):?string {
  return in_array($a['role']??'', ['admin','merchant','driver'], true) ? $a['role'] : null;
 }
 /** Snapshot TERFILTER untuk dashboard (v2.6.18, opsi b desain §2.2).
  * TIDAK PERNAH memanggil snapshot() mentah: tiap koleksi difilter di
  * server dari peran sesi login, jadi tidak satu baris pun milik
  * merchant/driver lain yang sampai ke browser. Aturan:
  * - admin: semua (sama seperti snapshot()) — KECUALI notifikasi, yang
  *   selalu hanya milik sendiri (v2.6.20).
  * - merchant: hanya orders yang storeId-nya dia; hanya walletTx miliknya;
  *   hanya produk/makanan tokonya; hanya review di ordernya (review
  *   menempel di order, jadi ikut terfilter); hanya conversations yang
  *   anggotanya dia; hanya notifications miliknya; hanya returns yang
  *   sellerId-nya tokonya; voucher platform + voucher tokonya sendiri;
  *   flash sale hanya untuk produk tokonya; delivery-locations hanya
  *   untuk driver yang mengantar ordernya; accounts hanya dirinya +
  *   counterparty (pembeli/driver/merchant dari order & chatnya).
  * - driver: HANYA orders yang driverId-nya dia (TIDAK termasuk pool
  *   order belum bertuan yang terlihat di snapshot() user app — pool itu
  *   untuk ambil order, dan fitur terima/tolak baru Fase 4); hanya
  *   walletTx miliknya; hanya review di ordernya; hanya conversations
  *   anggotanya dia; hanya notifications miliknya; hanya entri roster &
  *   availability & delivery-location miliknya; voucher platform saja;
  *   flash sale publik; accounts hanya dirinya + counterparty.
  * - buyer: bukan peran dashboard — dashboardBootstrap() menolak 403
  *   sebelum sampai ke sini; bila terpanggil langsung, require() di bawah
  *   menolak karena dashboardRole() null.
  * Bentuk kembalian SAMA dengan snapshot() (MAPS sebagai object, sisanya
  * array) supaya klien dashboard bisa memakai bentuk yang sama. */
 public function dashboardSnapshot(array $a, string $role):array {
  self::require(self::dashboardRole($a)===$role, 'Peran tidak cocok dengan dashboard.', 403);
  $me=$a['id']; $myStore=$a['storeId']??'';
  $users=$this->users();
  $storeOwner=[]; foreach($users as $u) if(!empty($u['storeId'])) $storeOwner[$u['storeId']]=$u['id'];
  $orders=$this->all('zeta-orders-v2');
  $visibleOrders=[];
  foreach($orders as $id=>$o){
   if($role==='admin') $visibleOrders[$id]=$o;
   elseif($role==='merchant' && in_array($myStore, $o['storeIds']??[], true)) $visibleOrders[$id]=$o;
   elseif($role==='driver' && ($o['driverId']??'')===$me) $visibleOrders[$id]=$o;
  }
  $convs=$this->all('zeta-conversations-v2');
  $visibleConvs=[];
  foreach($convs as $id=>$c){
   if($role==='admin' || in_array($me, $c['members']??[], true)) $visibleConvs[$id]=$c;
  }
  $returns=$this->all('zeta-returns-v2');
  $visibleReturns=[];
  foreach($returns as $id=>$r){
   if($role==='admin') $visibleReturns[$id]=$r;
   elseif($role==='merchant' && ($r['sellerId']??'')===$myStore) $visibleReturns[$id]=$r;
   // Buyer bukan peran dashboard (dashboardRole() null -> 403 sebelum
   // sampai ke sini), jadi tidak ada cabang buyer di sini. Pembeli
   // menerima retur lewat snapshot() user-app, yang sudah menyertakan
   // retur dengan buyerId === id sendiri; yang rusak adalah filter
   // frontend di OrdersPanel (FIX 6, 8 Des 2026).
   // driver bukan pihak retur -> tidak terlihat
  }
  // Counterparty: pembeli/driver/merchant dari order terlihat + anggota
  // chat terlihat + pembeli retur toko. Hanya merekalah yang muncul di
  // 'accounts' selain diri sendiri — JANGAN kirim profil/saldo pengguna lain.
  $party=[];
  foreach($visibleOrders as $o){
   if(!empty($o['customerId'])) $party[$o['customerId']]=true;
   if(!empty($o['driverId'])) $party[$o['driverId']]=true;
   foreach($o['storeIds']??[] as $sid) if(isset($storeOwner[$sid])) $party[$storeOwner[$sid]]=true;
  }
  foreach($visibleConvs as $c) foreach($c['members']??[] as $uid) $party[$uid]=true;
  foreach($visibleReturns as $r) if(!empty($r['buyerId'])) $party[$r['buyerId']]=true;
  $orderDriverIds=[];
  foreach($visibleOrders as $o) if(!empty($o['driverId'])) $orderDriverIds[$o['driverId']]=true;
  $myProductIds=[];
  if($role==='merchant'){foreach($this->all('zeta-products-v2') as $pid=>$p) if(($p['sellerId']??'')===$myStore) $myProductIds[$pid]=true;foreach($this->all('zeta-food-v2') as $pid=>$p) if(($p['restaurantId']??'')===$myStore) $myProductIds[$pid]=true;}
  $data=[];
  foreach(self::KEYS as $k){
   $items=$this->all($k); $visible=[];
   foreach($items as $id=>$v){
    $ok=false;
    // v2.6.20 notifikasi: SELALU milik sendiri, termasuk admin — kotak
    // masuk admin bukan arsip notifikasi semua pengguna; lonceng &
    // daftar notifikasi admin hanya menghitung/menampilkan miliknya.
    if($k==='zeta-notifications-v2') $ok=($v['userId']??'')===$me;
    elseif($role==='admin') $ok=true;
    elseif($k==='zeta-orders-v2') $ok=isset($visibleOrders[$id]);
    elseif($k==='zeta-conversations-v2') $ok=isset($visibleConvs[$id]);
    elseif($k==='zeta-returns-v2') $ok=isset($visibleReturns[$id]);
    elseif($k==='zeta-wallet-tx-v2') $ok=($v['userId']??'')===$me;
    elseif($k==='zeta-notifications-v2') $ok=($v['userId']??'')===$me;
    elseif($k==='zeta-tickets-v2') $ok=($v['userId']??'')===$me;
    elseif(in_array($k, ['zeta-food-v2','zeta-products-v2'], true)) $ok=$role==='merchant' && (($v['restaurantId']??$v['sellerId']??'')===$myStore);
    elseif($k==='zeta-drivers-v2') $ok=$role==='driver' && $id===$me;
    elseif($k==='zeta-vouchers-v2'){
     $ok=self::voucherStoreId($v)==='' || ($role==='merchant' && self::voucherStoreId($v)===$myStore);
     if($ok){ $v['savedBy']=array_values(array_intersect($v['savedBy']??[], [$me])); $v['usedBy']=array_values(array_intersect($v['usedBy']??[], [$me])); }
    }
    elseif($k==='zeta-delivery-issues-v1') $ok=isset($visibleOrders[$v['orderId']??'']) || ($role==='driver' && (($v['reporterId']??'')===$me || ($v['driverId']??'')===$me));
    elseif($k==='zeta-bundles-v1') $ok=$role==='merchant' && ($v['storeId']??'')===$myStore;
    elseif($k==='zeta-driver-docs-v1') $ok=$role==='driver' && ($v['driverId']??'')===$me;
    elseif($k==='zeta-withdrawals-v1') $ok=($v['userId']??'')===$me;
    elseif($k==='zeta-search-log-v1') $ok=($v['userId']??'')===$me;
    elseif($k==='zeta-login-attempts-v1') $ok=false;
    elseif($k==='zeta-settings-v1') $ok=true;
    elseif($k==='zeta-uploads-v1') $ok=($v['userId']??'')===$me;
    elseif($k==='zeta-flash-sale-v1') $ok=$role==='driver' || isset($myProductIds[$v['productId']??'']);
    elseif($k==='zeta-driver-availability-v2') $ok=$role==='driver' && $id===$me;
    elseif($k==='zeta-delivery-locations-v1') $ok=($role==='driver' && $id===$me) || ($role==='merchant' && isset($orderDriverIds[$id]));
    elseif(in_array($k, self::MAPS, true)) $ok=$id===$me;
    if($ok) $visible[$id]=$v;
   }
   $data[$k]=in_array($k, self::MAPS, true) ? (object)$visible : array_values($visible);
  }
  $accounts=[];
  foreach($users as $u){
   if($role==='admin'){ $accounts[]=self::sanitizeProfile($u); continue; }
   if($u['id']===$me){ $accounts[]=self::sanitizeProfile($u); continue; }
   // v2.6.20: admin SELALU masuk daftar akun peran non-admin (bentuk
   // teredaksi, sama seperti counterparty) — admin adalah lawan chat
   // yang sah (ChatWorkspace lama membolehkan chat dengan Super Admin),
   // jadi layar Chat dashboard butuh id/nama admin untuk membuka
   // percakapan baru. Bukan kebocoran baru: snapshot() user app sudah
   // menampilkan semua akun teredaksi ke semua peran.
   if(isset($party[$u['id']])||($u['role']??'')==='admin') $accounts[]=array_intersect_key($u, array_flip(['id','name','role','avatarInitials','avatarUrl','storeId','storeType','storeName','membershipTier','isVerified']));
  }
  return ['user'=>self::sanitizeProfile($a),'accounts'=>$accounts,'data'=>$data];
 }
 /** v2.6.18 fix: agregat ANONIM untuk driver (leaderboard & perbandingan).
  * Dipakai layar driver Performa/Penghasilan yang sebelumnya EmptyState
  * karena bootstrap driver hanya berisi datanya sendiri. TIDAK PERNAH
  * mengembalikan userId, saldo, detail order, atau profil lengkap
  * pengguna lain — hanya nama tampil + angka agregat. */
 public function driverAggregates(array $a):array {
  $orders=$this->all('zeta-orders-v2');
  $nama=[];foreach($this->users() as $u)if(($u['role']??'')==='driver')$nama[$u['id']]=$u['name']??'Driver';
  $per=[];
  $semuaRating=[];$finalSemua=0;$selesaiSemua=0;$durasiSemua=[];
  foreach($orders as $o){
   $did=(string)($o['driverId']??'');if($did==='')continue;
   $p=$per[$did]??['selesai'=>0,'penghasilan'=>0,'rating'=>[],'final'=>0,'batal'=>0,'durasi'=>[]];
   $st=(string)($o['status']??'');
   if($st==='completed'){
    $p['selesai']++;$p['penghasilan']+=(int)($o['payoutDriverAmount']??0);$p['final']++;$selesaiSemua++;$finalSemua++;
    $r=(int)($o['review']['rating']??0);if($r>=1&&$r<=5){$p['rating'][]=$r;$semuaRating[]=$r;}
    $m=$this->durasiStatusMenit($o,'driver_assigned','completed');if($m!==null){$p['durasi'][]=$m;$durasiSemua[]=$m;}
   }elseif($st==='cancelled'){$p['batal']++;$p['final']++;$finalSemua++;}
   $per[$did]=$p;
  }
  $board=[];foreach($per as $did=>$p){if($p['selesai']<=0)continue;$board[]=['_id'=>$did,'nama'=>$nama[$did]??'Driver','orderSelesai'=>$p['selesai'],'totalPenghasilan'=>$p['penghasilan']];}
  usort($board,fn($x,$y)=>$y['totalPenghasilan']<=>$x['totalPenghasilan']?:$y['orderSelesai']<=>$x['orderSelesai']?:strcmp($x['nama'],$y['nama']));
  $saya=null;
  if(($a['role']??'')==='driver'){
   $me=$per[$a['id']]??['selesai'=>0,'penghasilan'=>0];
   $rank=null;foreach($board as $i=>$b)if($b['_id']===$a['id']){$rank=$i+1;break;}
   $saya=['rank'=>$rank,'orderSelesai'=>$me['selesai'],'totalPenghasilan'=>$me['penghasilan']];
  }
  foreach($board as $i=>&$b){$b['rank']=$i+1;unset($b['_id']);}unset($b);
  // Susun ulang kunci agar rank tampil pertama.
  $board=array_map(fn($b)=>['rank'=>$b['rank'],'nama'=>$b['nama'],'orderSelesai'=>$b['orderSelesai'],'totalPenghasilan'=>$b['totalPenghasilan']],$board);
  $rata=function(array $v):?float{return count($v)>0?round(array_sum($v)/count($v),1):null;};
  return [
   'leaderboard'=>$board,
   'rataRata'=>[
    'rating'=>$rata($semuaRating),
    'tingkatPenyelesaian'=>$finalSemua>0?(int)round($selesaiSemua/$finalSemua*100):null,
    'kecepatanAntarMenit'=>count($durasiSemua)>0?(int)round(array_sum($durasiSemua)/count($durasiSemua)):null,
   ],
   'saya'=>$saya,
   'jumlahDriver'=>count($nama),
  ];
 }
 /** Selisih menit antar dua status di statusHistory (null bila tak ada). */
 private function durasiStatusMenit(array $o,string $dari,string $ke):?int {
  $h=$o['statusHistory']??[];if(!is_array($h))return null;$a=null;$b=null;
  foreach($h as $e){if(($e['status']??'')===$dari&&$a===null)$a=strtotime((string)($e['at']??''));if(($e['status']??'')===$ke)$b=strtotime((string)($e['at']??''));}
  if($a===false||$b===false||$a===null||$b===null||$b<$a)return null;return (int)round(($b-$a)/60);
 }
 public static function require(bool $yes,string $msg='Akses ditolak.',int $code=403):void {if(!$yes)throw new RuntimeException($msg,$code);}
 public function image(mixed $v):void {if(!$v)return;self::require(is_string($v)&&strlen($v)<8*1024*1024,'Foto maksimal 8 MB.',422);if(str_starts_with($v,'data:')){self::require((bool)preg_match('#^data:image/(jpeg|png|webp);base64,#',$v),'Format foto tidak valid.',422);$raw=base64_decode(explode(',',$v,2)[1],true);self::require($raw!==false&&@getimagesizefromstring($raw)!==false,'Isi foto tidak valid.',422);}else self::require((bool)preg_match('#^(https?://|/)#',$v),'Alamat foto tidak valid.',422);}
 public function patch(array $a,array $changes):void {
  self::require(count($changes)<=100,'Terlalu banyak perubahan.',422);$this->expireUnpaidOrders();$this->resetFlashSaleDay();$this->dispatchSimulatedOrders();$this->db->exec('BEGIN IMMEDIATE');
  try {foreach($changes as $c){$k=$c['key']??'';$id=(string)($c['id']??'');$n=$c['after']??null;$o=$this->get($k,$id);
   self::require(in_array($k,self::KEYS,true)&&$id!==''&&strlen($id)<160,'Kunci tidak valid.',422);
   if($n===null&&in_array($k,self::MAPS,true)){self::require(self::admin($a)||$id===$a['id']);self::require($o==($c['before']??null),'Data sudah berubah.',409);$q=$this->db->prepare('DELETE FROM records WHERE collection=? AND id=?');$q->execute([$k,$id]);continue;}
   // LOW-8: hapus entri roster driver hanya untuk admin (dipakai tombol
   // admin "Tolak" mitra). Cek `before` sama seperti hapus MAPS.
   if($n===null&&$k==='zeta-drivers-v2'){self::require(self::admin($a),'Hanya admin yang dapat menghapus entri roster driver.',403);self::require($o!==null&&$o==($c['before']??null),'Data sudah berubah.',409);$q=$this->db->prepare('DELETE FROM records WHERE collection=? AND id=?');$q->execute([$k,$id]);$this->audit($a['id'],'hapus:'.$k,$id);continue;}
   // v2.6.18 fix: hapus entri flash sale — merchant hanya produk tokonya
   // sendiri, admin boleh semua. authorize() tidak terpanggil saat hapus
   // ($n null), jadi cek kepemilikan di sini via flashSaleOwner().
   if($n===null&&$k==='zeta-flash-sale-v1'){self::require($o!==null,'Entri flash sale tidak ditemukan.',422);self::require($o==($c['before']??null),'Data sudah berubah.',409);$this->flashSaleOwner($a,$o);$q=$this->db->prepare('DELETE FROM records WHERE collection=? AND id=?');$q->execute([$k,$id]);$this->audit($a['id'],'hapus:'.$k,$id);continue;}
   self::require($n!==null,'Penghapusan record tidak diizinkan; gunakan pembatalan atau isi kosong.',422);
   // Cegah overwrite diam-diam antar browser. Voucher digabung per pengguna.
   if($k!=='zeta-vouchers-v2')self::require($o==($c['before']??null),'Data sudah berubah. Muat ulang lalu ulangi tindakan.',409);
   $n=$this->authorize($a,$k,$id,$o,$n);
   $this->put($k,$id,$n);$this->audit($a['id'],'ubah:'.$k,$id);
  }$this->db->exec('COMMIT');}catch(\Throwable $e){$this->db->exec('ROLLBACK');throw $e;}
 }
 private function authorize(array $a,string $k,string $id,mixed $o,mixed $n):mixed {
  $admin=self::admin($a);
  if(in_array($k,self::MAPS)){self::require($admin||$id===$a['id']);if($k==='zeta-wishlist-v1'){self::require(is_array($n),'Wishlist tidak valid.',422);self::require(count($n)===count(array_unique($n)),'Wishlist tidak valid.',422);foreach($n as $pid){self::require(is_string($pid)&&$this->get('zeta-products-v2',$pid)!==null,'Produk favorit tidak ditemukan.',422);}}return $n;}
  self::require(is_array($n)&&($n['id']??'')===$id,'ID tidak valid.',422);
  if(in_array($k,['zeta-food-v2','zeta-products-v2'])){
   $owner=$n['restaurantId']??$n['sellerId']??'';$oldOwner=$o['restaurantId']??$o['sellerId']??$owner;
   self::require($admin||($a['role']==='merchant'&&$owner===($a['storeId']??'')&&$oldOwner===$owner));
   $store=array_values(array_filter($this->users(),fn($u)=>($u['storeId']??'')===$owner));self::require((bool)$store,'Toko tidak ditemukan.',422);
   self::require(is_numeric($n['price']??null)&&$n['price']>0&&filter_var($n['stock']??null,FILTER_VALIDATE_INT)!==false&&$n['stock']>=0&&!empty($n['name']),'Nama, harga atau stok tidak valid.',422);
   // A11: harga promo & periode diskon (data saja — belum mengubah hitungan checkout).
   if(array_key_exists('promoPrice',$n)&&$n['promoPrice']!==null)self::require(is_int($n['promoPrice'])&&$n['promoPrice']>0&&$n['promoPrice']<(int)$n['price'],'Harga promo harus di bawah harga normal.',422);
   foreach(['promoStart','promoEnd'] as $f)if(!empty($n[$f]))self::require(strtotime((string)$n[$f])!==false,'Periode diskon tidak valid.',422);
   if(!empty($n['promoStart'])&&!empty($n['promoEnd']))self::require(strtotime((string)$n['promoStart'])<=strtotime((string)$n['promoEnd']),'Periode diskon tidak valid.',422);
   foreach(['image','imageUrl'] as $f)$this->image($n[$f]??null);return $n;
  }
  if($k==='zeta-orders-v2')return $this->order($a,$o,$n);
  if($k==='zeta-conversations-v2'){
   self::require(is_array($n['members']??null)&&is_array($n['messages']??[]),'Anggota atau pesan tidak valid.',422);
   self::require($admin||in_array($a['id'],$o['members']??$n['members']??[],true));
   self::require(count($n['members']??[])===2,'Pilih dua anggota percakapan.',422);
   foreach($n['members'] as $uid)self::require($this->user($uid)!==null,'Anggota tidak ditemukan.',422);
   if($o)self::require($o['members']===$n['members'],'Anggota tidak boleh diganti.',422);
   $old=$o['messages']??[];$new=$n['messages']??[];self::require(array_slice($new,0,count($old))===$old,'Pesan lama tidak boleh diubah.',422);
   foreach(array_slice($new,count($old)) as &$msg){self::require(($msg['sender']??'')===$a['id']&&(!empty(trim($msg['text']??''))||!empty($msg['image'])),'Pengirim atau pesan tidak valid.',422);$this->image($msg['image']??null);}
   if(count($new)>count($old)){$first=array_slice($new,count($old))[0];$this->notify(array_values(array_diff($n['members'],[$a['id']])),'chat','Pesan baru dari '.$a['name'],mb_substr(trim($first['text']??'Foto'),0,120));}
   return $n;
  }
  if($k==='zeta-vouchers-v2'){
   if(!$o){self::require($admin||($a['role']==='merchant'&&self::voucherStoreId($n)===($a['storeId']??'')));self::require(($n['amount']??0)>0&&($n['minimum']??-1)>=0&&strtotime($n['expires']??'')!==false,'Aturan voucher tidak valid.',422);$n['merchantId']=self::voucherStoreId($n);$n['storeId']=$n['merchantId'];$n['savedBy']=[];$n['usedBy']=[];$n['disabled']=false;return $n;}
   foreach(['id','code','amount','minimum','expires','storeId','merchantId'] as $f)self::require(($o[$f]??null)===($n[$f]??null),'Aturan voucher lama tidak boleh diubah.',422);
   self::require(is_array($n['savedBy']??[])&&is_array($n['usedBy']??[]),'Daftar voucher tidak valid.',422);
   // v2.6.25 (8 Des 2026): nonaktifkan darurat — HANYA admin yang boleh
   // mengubah flag disabled; aturan voucher lain tetap tidak bisa diubah.
   if(array_key_exists('disabled',$n)&&($n['disabled']??false)!==($o['disabled']??false)){self::require($admin,'Hanya admin yang dapat menonaktifkan voucher.',403);$o['disabled']=(bool)$n['disabled'];}
   $saved=$o['savedBy']??[];if(in_array($a['id'],$n['savedBy']??[],true))$saved[]=$a['id'];else $saved=array_diff($saved,[$a['id']]);$o['savedBy']=array_values(array_unique($saved));return $o;
  }
  if($k==='zeta-drivers-v2'){
   // HIGH-1: entri roster hanya dibuat admin atau server-side (seedStore
   // saat registrasi driver). Driver biasa pada entrinya sendiri HANYA
   // boleh mengubah isOnline (toggle online di App.tsx); isVerified,
   // plat, kendaraan, rating dll. hanya boleh diubah admin.
   if($o===null){self::require($admin,'Hanya admin yang dapat menambahkan entri roster driver.',403);}
   elseif(!$admin){
    self::require($id===$a['id'],'Entri roster ini bukan milik Anda.',403);
    if(array_key_exists('isOnline',$n))self::require(is_bool($n['isOnline']),'Status online tidak valid.',422);
    foreach($n as $f=>$v){if($f!=='isOnline')self::require(($o[$f]??null)===$v,'Hanya status online yang dapat Anda ubah.',403);}
    foreach($o as $f=>$v){if($f!=='isOnline')self::require(array_key_exists($f,$n)&&$n[$f]===$v,'Hanya status online yang dapat Anda ubah.',403);}
   }
   return $n;
  }
  if($k==='zeta-tickets-v2'){self::require($admin||($n['userId']??'')===$a['id']&&(!$o||($o['userId']??'')===$a['id']));
   // FIX 6 (8 Des 2026): validasi isi tiket — sebelumnya subjek/pesan/
   // kategori kosong atau sembarang lolos ke server. Saat dibuat: subjek
   // 3-200 karakter, pesan 3-2000 karakter, kategori harus salah satu
   // yang dipakai aplikasi (layanan/pembayaran/mitra/sistem). Saat diubah:
   // hanya field yang berubah yang divalidasi, supaya balasan admin ke
   // tiket lama tetap bisa masuk.
   $cekSubjek=$o===null||($n['subject']??null)!==($o['subject']??null);
   $cekPesan=$o===null||($n['message']??null)!==($o['message']??null);
   $cekKat=$o===null||($n['category']??null)!==($o['category']??null);
   if($cekSubjek){$subj=trim((string)($n['subject']??''));self::require(mb_strlen($subj)>=3&&mb_strlen($subj)<=200,'Subjek tiket 3-200 karakter.',422);$n['subject']=$subj;}
   if($cekPesan){$pesan=trim((string)($n['message']??''));self::require(mb_strlen($pesan)>=3&&mb_strlen($pesan)<=2000,'Pesan tiket 3-2000 karakter.',422);$n['message']=$pesan;}
   if($cekKat)self::require(in_array($n['category']??'', ['layanan','pembayaran','mitra','sistem'],true),'Kategori tiket tidak valid.',422);
   if(!$admin)unset($n['adminReply']);return $n;}
  if($k==='zeta-notifications-v2'){
   // Notifikasi dibuat server saat status pesanan/chat/retur berubah; browser hanya boleh menandai dibaca.
   self::require($o!==null,'Notifikasi dibuat server, bukan dari browser.',422);
   self::require($admin||($o['userId']??'')===$a['id'],'Notifikasi ini bukan milik Anda.',403);
   foreach(['id','userId','type','title','body','orderId','returnId','createdAt'] as $f)self::require(($n[$f]??null)===($o[$f]??null),'Notifikasi hanya bisa ditandai dibaca.',422);
   self::require(($o['read']??false)===false&&($n['read']??false)===true,'Notifikasi sudah dibaca.',422);
   return $n;
  }
  if($k==='zeta-returns-v2')return $this->returnCase($a,$id,$o,$n);
  if($k==='zeta-delivery-issues-v1')return $this->deliveryIssue($a,$id,$o,$n);
  if($k==='zeta-bundles-v1'){
   $owner=$n['storeId']??'';self::require($admin||($a['role']==='merchant'&&$owner===($a['storeId']??'')),'Bundel hanya untuk toko sendiri.',403);
   self::require(!empty($n['name'])&&is_string($n['name']),'Nama bundel wajib ada.',422);
   self::require(is_int($n['bundlePrice']??null)&&$n['bundlePrice']>0,'Harga bundel tidak valid.',422);
   self::require(is_array($n['items']??null)&&count($n['items'])>0,'Bundel harus berisi produk.',422);
   foreach($n['items'] as $it){self::require(is_int($it['quantity']??null)&&$it['quantity']>0,'Jumlah produk bundel tidak valid.',422);
    $p=$this->get('zeta-products-v2',$it['productId']??'')??$this->get('zeta-food-v2',$it['productId']??'');
    self::require($p!==null,'Produk bundel tidak ditemukan.',422);
    self::require((($p['sellerId']??$p['restaurantId']??''))===$owner,'Produk bundel harus dari toko sendiri.',422);}
   if(isset($n['originalPrice']))self::require(is_int($n['originalPrice'])&&$n['originalPrice']>=$n['bundlePrice'],'Harga coret tidak valid.',422);
   $n['isActive']=$n['isActive']??true;self::require(is_bool($n['isActive']),'Status aktif bundel tidak valid.',422);
   if(!$o)$n['createdAt']=gmdate('c');
   return $n;
  }
  if($k==='zeta-driver-docs-v1'){
   if($o===null){
    self::require($admin||($a['role']==='driver'&&($n['driverId']??'')===$a['id']),'Dokumen hanya untuk driver sendiri.',403);
    self::require(in_array($n['docType']??'', ['SIM','STNK']),'Jenis dokumen tidak valid.',422);
    if(!empty($n['fileUrl']??''))$this->image($n['fileUrl']);
    $n['status']='pending';$n['uploadedAt']=gmdate('c');unset($n['verifiedAt']);
    return $n;
   }
   if($admin){
    self::require(in_array($n['status']??'', ['pending','verified','rejected']),'Status dokumen tidak valid.',422);
    foreach(['id','driverId','docType','fileUrl','uploadedAt'] as $f)self::require(($n[$f]??null)===($o[$f]??null),'Detail dokumen tidak boleh diubah.',422);
    if(($n['status']??'')==='verified'&&($o['status']??'')!=='verified')$n['verifiedAt']=gmdate('c');
    return $n;
   }
   self::require(($o['driverId']??'')===$a['id'],'Dokumen ini bukan milik Anda.',403);
   self::require(in_array($o['status']??'', ['pending','rejected']),'Dokumen terverifikasi tidak dapat diubah.',422);
   foreach(['id','driverId','docType'] as $f)self::require(($n[$f]??null)===($o[$f]??null),'Detail dokumen tidak boleh diubah.',422);
   if(!empty($n['fileUrl']??''))$this->image($n['fileUrl']);
   // v2.6.24: upload ulang dokumen yang DITOLAK (fileUrl baru) mengembalikan
   // status ke 'pending' — ProfilScreen mengirim {...lama, fileUrl: baru}
   // sehingga status kiriman masih 'rejected'; server yang membaliknya ke
   // 'pending' dan membersihkan alasan penolakan lama. Tanpa file baru,
   // status tetap tidak boleh diubah driver (tetap 422 di bawah).
   // Dokumen terverifikasi tetap tidak bisa diubah (require di atas).
   $newFile=!empty($n['fileUrl']??'')&&($n['fileUrl']??'')!==($o['fileUrl']??'');
   if(($o['status']??'')==='rejected'){
    // Dokumen yang ditolak hanya bisa diajukan ulang dengan file baru —
    // tanpa file baru, rejected -> pending DITOLAK (jalur else di bawah
    // meloloskan status kiriman 'pending', jadi wajibkan $newFile di sini).
    self::require($newFile,'Dokumen yang ditolak hanya dapat diajukan ulang dengan file baru.',422);
    $n['status']='pending';unset($n['rejectReason'],$n['verifiedAt']);
   }
   else self::require(($n['status']??'pending')==='pending','Status dokumen hanya diubah admin.',422);
   $n['uploadedAt']=gmdate('c');
   return $n;
  }
  if($k==='zeta-withdrawals-v1')return $this->withdrawal($a,$id,$o,$n);
  if($k==='zeta-flash-sale-v1')return $this->flashSale($a,$id,$o,$n);
  if(in_array($k,['zeta-search-log-v1','zeta-login-attempts-v1','zeta-uploads-v1'],true))throw new RuntimeException('Koleksi ini dibuat server, bukan dari browser.',422);
  if($k==='zeta-settings-v1')throw new RuntimeException('Pengaturan diubah lewat /api/settings.',422);
  if($k==='zeta-wallet-tx-v2'){throw new RuntimeException('Riwayat transaksi dibuat server.',422);}
  throw new RuntimeException('Koleksi tidak dikenal.',422);
 }
 /** v2.6.18 fix: entri flash sale (zeta-flash-sale-v1) — bentuk seed:
  * {id, productId, promoPrice, quotaTotal, quotaLeft, day}. Merchant
  * BOLEH menambah/mengubah entri yang productId-nya produk/makanan
  * tokonya sendiri; admin boleh semua; merchant lain & peran lain
  * DITOLAK (buyer/driver hanya baca). */
 private function flashSale(array $a,string $id,?array $o,array $n):array {
  $admin=self::admin($a);
  self::require($admin||($a['role']??'')==='merchant','Hanya admin atau merchant yang dapat mengubah flash sale.',403);
  // productId tidak boleh dipindah ke produk toko lain saat ubah.
  if($o!==null)self::require(($o['productId']??'')===($n['productId']??''),'Produk flash sale tidak boleh diganti; hapus lalu buat baru.',422);
  $this->flashSaleOwner($a,$n);
  $p=$this->get('zeta-products-v2',(string)($n['productId']??''))??$this->get('zeta-food-v2',(string)($n['productId']??''));
  self::require($p!==null,'Produk flash sale tidak ditemukan.',422);
  self::require(is_int($n['promoPrice']??null)&&$n['promoPrice']>0&&$n['promoPrice']<(int)$p['price'],'Harga promo harus di bawah harga normal.',422);
  self::require(filter_var($n['quotaTotal']??null,FILTER_VALIDATE_INT)!==false&&(int)$n['quotaTotal']>0,'Kuota flash sale tidak valid.',422);
  $n['quotaTotal']=(int)$n['quotaTotal'];
  if($o===null){
   // Buat baru: hari promo = hari ini (WIB) & kuota penuh — nilai kiriman
   // client diabaikan supaya tidak bisa membuat promo kemarin/besok.
   $n['day']=(new \DateTimeImmutable('now',new \DateTimeZone('Asia/Jakarta')))->format('Y-m-d');
   $n['quotaLeft']=$n['quotaTotal'];
  }else{
   $n['day']=$o['day']??$n['day']??'';
   self::require(filter_var($n['quotaLeft']??null,FILTER_VALIDATE_INT)!==false&&(int)$n['quotaLeft']>=0&&(int)$n['quotaLeft']<=$n['quotaTotal'],'Sisa kuota tidak valid.',422);
   $n['quotaLeft']=(int)$n['quotaLeft'];
  }
  return $n;
 }
 /** Kepemilikan produk sebuah entri flash sale: admin boleh semua;
  * merchant hanya bila owner produk (sellerId/restaurantId) = storeId-nya. */
 private function flashSaleOwner(array $a,array $entry):void {
  if(self::admin($a))return;
  $p=$this->get('zeta-products-v2',(string)($entry['productId']??''))??$this->get('zeta-food-v2',(string)($entry['productId']??''));
  self::require($p!==null,'Produk flash sale tidak ditemukan.',422);
  self::require(($p['sellerId']??$p['restaurantId']??'')===($a['storeId']??''),'Flash sale ini bukan produk toko Anda.',403);
 }
 /** A14: laporan masalah pengiriman. Buat: driver yang ditugaskan / pembeli
  * order itu / admin. Ubah status: hanya admin. */
 private function deliveryIssue(array $a,string $id,?array $o,array $n):array {
  $admin=self::admin($a);
  if(!$o){
   $order=$this->get('zeta-orders-v2',$n['orderId']??'');self::require($order!==null,'Pesanan tidak ditemukan.',422);
   $isDriver=($a['role']==='driver'&&($order['driverId']??'')===$a['id']);
   $isBuyer=($order['customerId']??'')===$a['id'];
   self::require($admin||$isDriver||$isBuyer,'Laporan hanya oleh driver atau pembeli pesanan ini.',403);
   // v2.6.24: gating laporan — PENCERMINAN PERSIS tombol "Laporkan masalah"
   // klien: boleh bila status BUKAN 'cancelled' DAN (paymentState === 'paid'
   // ATAU status termasuk driver_assigned / driver_arrived / in_transit /
   // completed). Selain itu 422, supaya tombol tidak tampil untuk status
   // yang lalu ditolak server. (COD yang belum jalan — pending + cod —
   // tetap ditolak; COD yang sudah diantar/selesai lolos lewat status.)
   self::require(($order['status']??'')!=='cancelled'&&(($order['paymentState']??'')==='paid'||in_array($order['status']??'', ['driver_assigned','driver_arrived','in_transit','completed'], true)),'Laporan masalah hanya untuk pesanan yang sudah dibayar atau sedang diantar/selesai.',422);
   // v2.6.24: maksimal SATU laporan terbuka per pesanan (open/in_progress).
   foreach($this->all('zeta-delivery-issues-v1') as $ex){self::require(!(($ex['orderId']??'')===($order['id'])&&in_array($ex['status']??'', ['open','in_progress'], true)),'Sudah ada laporan terbuka untuk pesanan ini.',422);}
   self::require(in_array($n['type']??'', self::ISSUE_TYPES),'Jenis masalah tidak valid.',422);
   $desc=trim($n['description']??'');self::require(mb_strlen($desc)>=3&&mb_strlen($desc)<=500,'Deskripsi masalah 3-500 karakter.',422);
   if(!empty($n['photo']??''))$this->image($n['photo']);
   $n['reporterId']=$a['id'];$n['reporterRole']=$a['role'];$n['driverId']=$order['driverId']??'';$n['buyerId']=$order['customerId']??'';$n['status']='open';$n['createdAt']=gmdate('c');unset($n['resolvedAt'],$n['resolutionNote']);
   $this->notify($this->storeOwners($order),'order','Laporan masalah pengiriman','Driver/pembeli melaporkan masalah pada '.$order['code'].'.',$order['id']);
   return $n;
  }
  self::require($admin,'Status laporan hanya diubah admin.',403);
  self::require(in_array($n['status']??'', ['open','in_progress','resolved']),'Status laporan tidak valid.',422);
  foreach(['id','orderId','driverId','buyerId','reporterId','reporterRole','type','description','photo','createdAt'] as $f)self::require(($n[$f]??null)===($o[$f]??null),'Detail laporan tidak boleh diubah.',422);
  if(($n['status']??'')==='resolved'&&($o['status']??'')!=='resolved'){$n['resolvedAt']=gmdate('c');$note=trim($n['resolutionNote']??'');self::require(mb_strlen($note)>=1&&mb_strlen($note)<=500,'Catatan penyelesaian 1-500 karakter.',422);
   // v2.6.20 notifikasi: pelapor (pembeli/driver) diberitahu saat laporan diselesaikan.
   $ord=$this->get('zeta-orders-v2',$o['orderId']??'');
   $this->notify([($o['reporterId']??'')],'order','Laporan masalah diselesaikan','Laporan masalah pada '.($ord['code']??($o['orderId']??'')).' diselesaikan: '.$note,$o['orderId']??null);}
  return $n;
 }
 /** A24: pengajuan penarikan saldo. Alur: pending -> approved (admin; saldo
  * berkurang SEKALI di sini, idempotent via flag deducted) -> completed;
  * pending -> rejected (tanpa potongan). Penarikan TIDAK mengubah payout. */
 /** ITEM 13: dana escrow yang masih ditahan untuk satu merchant — filter
  * persis sama dengan KeuanganScreen.tsx (ditahan): paymentState='paid'
  * AND escrowState='held' AND status bukan completed/cancelled, dijumlah
  * per subtotal, hanya order yang storeIds-nya memuat storeId merchant
  * (satu merchant = satu storeId di profil user, lih. owns()/snapshot()).
  * Dipakai withdrawal() supaya dana yang masih ditahan tidak bisa ditarik
  * sebelum pesanan selesai. */
 private function heldEscrowForMerchant(string $userId):int{
  $row=$this->user($userId);if($row===null)return 0;
  $p=json_decode($row['profile'],true);$storeId=(string)($p['storeId']??'');
  if($storeId==='')return 0;
  $held=0;
  foreach($this->all('zeta-orders-v2') as $o){
   if(($o['paymentState']??'')!=='paid')continue;
   if(($o['escrowState']??'')!=='held')continue;
   if(in_array($o['status']??'', ['completed','cancelled'],true))continue;
   if(!in_array($storeId, $o['storeIds']??[],true))continue;
   $held+=(int)($o['subtotal']??0);
  }
  return $held;
 }
 /** Terapkan persetujuan penarikan: potong saldo SEKALI (guard flag
  * deducted), catat walletTx, beri tahu pemilik. Dipakai persetujuan
  * admin maupun auto-approve (mode otomatis) — efeknya harus persis
  * sama di kedua jalur. Dipanggil di dalam transaksi pemanggil. */
 private function terapkanPersetujuanPenarikan(array $o,array &$n):void{
  $row=$this->user($o['userId']);self::require($row!==null,'Pengguna tidak ditemukan.',422);
  $p=json_decode($row['profile'],true);$total=(int)$o['amount'];
  $available=(int)($p['zetaPayBalance']??0)-$this->heldEscrowForMerchant($o['userId']);
  self::require($available>=$total,'Saldo tidak mencukupi saat persetujuan.',422);
  $p['zetaPayBalance']-=$total;$this->saveUser($p);
  $this->walletTx($o['userId'],'withdrawal',-$total,$o['id'],'Penarikan saldo ke '.$o['bankName'].' ••••'.$o['bankAccountLast4']);
  $n['deducted']=true;
  $this->notify([$o['userId']],'withdrawal','Penarikan disetujui','Penarikan Rp'.number_format($total,0,',','.').' disetujui; saldo berkurang.',null);
 }
 /** Syarat auto-approve penarikan (mode pencairan otomatis, 8 Des 2026):
  * mode 'auto', jumlah ≤ batas auto, akun aktif + terverifikasi, dan
  * nama pemilik rekening sama dengan nama akun. Satu saja tidak lolos
  * → pengajuan tetap pending untuk tinjauan manual. */
 private function layakAutoPenarikan(array $p,int $amount):bool{
  if((string)$this->setting('withdrawalMode','manual')!=='auto')return false;
  if($amount>(int)$this->setting('withdrawalAutoMax',3000000))return false;
  if(($p['accountStatus']??'aktif')!=='aktif')return false;
  if(($p['isVerified']??true)!==true)return false;
  $rapikan=fn(string $s):string=>mb_strtolower(trim((string)preg_replace('/\s+/',' ',$s)));
  $holder=$rapikan((string)($p['bankAccountHolder']??$p['name']??''));
  $nama=$rapikan((string)($p['name']??''));
  if($holder===''||$holder!==$nama)return false;
  return true;
 }
 private function withdrawal(array $a,string $id,?array $o,array $n):array {
  $admin=self::admin($a);
  if(!$o){
   self::require(($n['userId']??'')===$a['id'],'Penarikan hanya untuk akun sendiri.',403);
   $amount=$n['amount']??0;self::require(is_int($amount)&&$amount>0,'Jumlah penarikan tidak valid.',422);
   $min=(int)$this->setting('withdrawalMinAmount',50000);self::require($amount>=$min,'Minimal penarikan Rp'.number_format($min,0,',','.'),422);
   $fee=(int)$this->setting('withdrawalFee',0);self::require($amount>$fee,'Jumlah penarikan harus lebih besar dari biaya admin.',422);
   $row=$this->user($a['id']);$p=json_decode($row['profile'],true);
   self::require(!empty($p['bankName'])&&!empty($p['bankAccountNumber']),'Isi rekening bank di profil dulu.',422);
   $available=(int)($p['zetaPayBalance']??0)-$this->heldEscrowForMerchant($a['id']);
   self::require($available>=$amount,'Saldo tidak mencukupi.',422);
   $n['userRole']=$a['role'];$n['bankName']=$p['bankName'];$n['bankAccountHolder']=$p['bankAccountHolder']??$p['name'];
   $n['bankAccountLast4']=substr(preg_replace('/\D/','',(string)$p['bankAccountNumber']),-4);
   $n['fee']=$fee;$n['status']='pending';$n['deducted']=false;$n['createdAt']=gmdate('c');unset($n['decidedAt'],$n['decidedBy'],$n['note'],$n['approvedBy']);
   // v2.6.25 (8 Des 2026): mode pencairan otomatis — pengajuan yang lolos
   // semua aturan langsung disetujui saat dibuat (saldo dipotong sekali,
   // walletTx + notifikasi sama persis seperti persetujuan admin).
   // Yang tidak lolos tetap pending untuk ditinjau manual.
   if($this->layakAutoPenarikan($p,$amount)){
    $n['status']='approved';$n['decidedAt']=gmdate('c');$n['decidedBy']='auto';$n['approvedBy']='auto';
    $this->terapkanPersetujuanPenarikan($n,$n);
    $this->audit($a['id'],'penarikan-otomatis',$id);
    return $n;
   }
   // v2.6.20 notifikasi: pengajuan penarikan baru diberitahukan ke admin.
   $this->notify(array_values(array_map(fn($u)=>$u['id'],array_filter($this->users(),fn($u)=>($u['role']??'')==='admin'))),'withdrawal','Pengajuan penarikan baru','Pengajuan penarikan Rp'.number_format($amount,0,',','.').' dari '.($a['name']??'pengguna').' menunggu keputusan Anda.',null);
   return $n;
  }
  self::require($admin,'Keputusan penarikan hanya oleh admin.',403);
  $old=$o['status']??'';
  self::require(in_array($old, ['pending','approved'], true),'Pengajuan penarikan sudah final.',422);
  self::require(in_array($n['status']??'', $old==='pending'?['approved','rejected']:['completed']), 'Transisi status penarikan tidak valid.',422);
  foreach(['id','userId','userRole','amount','fee','bankName','bankAccountHolder','bankAccountLast4','createdAt'] as $f)self::require(($n[$f]??null)===($o[$f]??null),'Detail penarikan tidak boleh diubah.',422);
  $note=trim($n['note']??'');self::require($note===''||mb_strlen($note)<=500,'Catatan maksimal 500 karakter.',422);
  $n['note']=$note;$n['decidedAt']=gmdate('c');$n['decidedBy']=$a['id'];
  if(($n['status']??'')==='approved'&&empty($o['deducted'])){$this->terapkanPersetujuanPenarikan($o,$n);$n['approvedBy']='manual';}
  // v2.6.20 notifikasi: penarikan ditolak juga diberitahukan ke pemiliknya.
  if(($n['status']??'')==='rejected'&&($old??'')==='pending')$this->notify([$o['userId']],'withdrawal','Penarikan ditolak','Penarikan Rp'.number_format((int)$o['amount'],0,',','.').' ditolak'.($note!==''?': '.$note:'.'),null);
  return $n;
 }
 /** Notifikasi dibuat server di dalam transaksi yang sama dengan pemicunya; browser hanya menandai dibaca. */
 public function notify(array $userIds,string $type,string $title,string $body,?string $orderId=null,?string $returnId=null):void{
  foreach(array_unique($userIds) as $uid){if(!$uid||$this->user($uid)===null)continue;$id='notif-'.bin2hex(random_bytes(8));$this->put('zeta-notifications-v2',$id,['id'=>$id,'userId'=>$uid,'type'=>$type,'title'=>$title,'body'=>$body,'orderId'=>$orderId,'returnId'=>$returnId,'read'=>false,'createdAt'=>gmdate('c')]);}
 }
 public function walletTx(string $userId,string $kind,int $amount,?string $orderId,string $note):void{
  $id='wtx-'.bin2hex(random_bytes(8));$this->put('zeta-wallet-tx-v2',$id,['id'=>$id,'userId'=>$userId,'kind'=>$kind,'amount'=>$amount,'orderId'=>$orderId,'note'=>$note,'createdAt'=>gmdate('c')]);
 }
 private function storeOwners(array $order):array{return array_values(array_map(fn($u)=>$u['id'],array_filter($this->users(),fn($u)=>in_array($u['storeId']??'', $order['storeIds']??[],true))));}
 /** v2.6.17 payout §6.1: ongkir market dihitung ulang dari checkout.shippingType
  * + subtotal (reguler Rp12.000 / instant Rp20.000, −Rp12.000 bila subtotal
  * ≥ Rp30.000). Rumus sama persis dengan saat order dibuat. */
 private static function marketShippingFee(array $o):int{$ship=(($o['checkout']['shippingType']??'reguler')==='instant')?20000:12000;if(((int)($o['subtotal']??0))>=30000)$ship-=12000;return max(0,$ship);}
 /** v2.6.17 payout §6.0-6.1: bagi fare akhir menjadi bagian merchant & driver.
  * feeKotor dihitung ulang deterministik dari field tersimpan (tidak ada field
  * ongkir di order): food -> fare('food', distanceKm); market -> ongkir dari
  * checkout.shippingType + subtotal; ride/car/send -> fare(type, distanceKm,
  * weightKg) + tip. merchantShare = max(0, fare − feeKotor); driverShare =
  * fare − merchantShare — diskon menekan merchant dulu, total terdistribusi
  * penuh, tanpa komisi platform.
  * FIX 11 (8 Des 2026): ongkir minimum driver (setting driverMinFee,
  * default Rp8.000). Bila ada driver yang ditugaskan dan bagiannya di bawah
  * minimum, kekurangannya diambil dari bagian merchant — gratis ongkir
  * adalah promo merchant, jadi merchant yang menanggungnya. driver =
  * max(bagian, min(minFee, fare)); merchant = max(0, fare − driver), jadi
  * fare kecil tidak pernah membuat merchant negatif atau menciptakan uang.
  * Tanpa driver yang ditugaskan, pembagian tidak berubah. $assumeDriver
  * dipakai saat merchant dikredit di waktu bayar (driver belum ditugaskan
  * saat itu, tapi pesanan food/market selalu lewat driver_assigned sebelum
  * selesai): merchant dikredit dengan reservasi minimum, dan bila pesanan
  * ternyata selesai tanpa driver, reservasi dikembalikan lewat
  * tambahPayoutMerchant() di applyCompletionEffects(). Tanpa reservasi ini
  * merchant mendapat fare penuh di waktu bayar lalu driver mendapat 8000
  * di waktu selesai — total 8000 lebih dari fare (uang tercipta). */
 private static function payoutSplit(array $o, int $minFee = 8000, bool $assumeDriver = false):array{
  $fare=(int)($o['fare']??0);$type=$o['type']??'';
  $fee=match($type){
   'food'=>(int)self::fare('food',(float)($o['distanceKm']??0)),
   'market'=>self::marketShippingFee($o),
   'ride'=>(int)self::fare('ride',(float)($o['distanceKm']??0))+(int)($o['tip']??0),
   'car'=>(int)self::fare('car',(float)($o['distanceKm']??0),1,(string)($o['carClass']??'standard'))+(int)($o['tip']??0),
   'send'=>(int)self::fare('send',(float)($o['distanceKm']??0),(float)($o['packageDetails']['weightKg']??1))+(int)($o['tip']??0),
   default=>0,
  };
  $merchant=max(0,$fare-$fee);
  $driver=$fare-$merchant;
  if((!empty($o['driverId'])||$assumeDriver)&&$minFee>0){
   $driver=max($driver,min($minFee,$fare));
   $merchant=max(0,$fare-$driver);
  }
  return ['fee'=>$fee,'merchant'=>$merchant,'driver'=>$driver];
 }
 /** v2.6.17 payout §6.2: kredit merchant pemilik storeIds[0] sebesar
  * merchantShare; tulis flag+nominal ke $n (order yang sedang disimpan).
  * Nominal 0 atau tipe tanpa merchant tetap menandai flag (tidak ada yang
  * harus dibayar). Bila merchant tidak ditemukan padahal ada nominal, flag
  * dibiarkan kosong supaya jaring pengaman completed bisa mencoba lagi. */
 /** Efek samping penyelesaian pesanan: cashback 1% dari cashbackBase
  * (sekali saja) + payout driver/merchant (sekali saja; jaring pengaman
  * merchant mencakup order COD dan order paid pra-2.6.17) + escrow 'held'
  * -> 'released'. Dipakai order() saat status berubah ke completed, dan
  * sapuan dispatchSimulatedOrders() saat pesanan simulasi yang macet di
  * in_transit diselesaikan otomatis setelah timeout — supaya penyelesaian
  * otomatis tidak menghilangkan hak pembeli/driver/merchant. Bila status
  * tidak berubah ke completed, nilai cashback dipertahankan dari $o. */
 private function applyCompletionEffects(array &$n,array $o):void{
  $toCompleted=($n['status']??'')==='completed'&&($o['status']??'')!=='completed'&&in_array($n['paymentState']??$o['paymentState']??'pending',['paid','cod'],true);
  if(!$toCompleted){$n['cashbackEarned']=$o['cashbackEarned']??0;$n['cashbackCredited']=$o['cashbackCredited']??false;return;}
  if(empty($o['cashbackCredited'])){
   $base=(int)($o['cashbackBase']??(in_array($o['type']??'', ['food','market'],true)?($o['subtotal']??0):max(0,(int)($o['fare']??0)-(int)($o['tip']??0))));
   $amount=(int)floor($base*0.01);$n['cashbackEarned']=$amount;$n['cashbackCredited']=true;
   if($amount>0){$buyerRow=$this->user($o['customerId']);if($buyerRow!==null){$bp=json_decode($buyerRow['profile'],true);$bp['zetaPoints']=(int)($bp['zetaPoints']??0)+$amount;$this->saveUser($bp);}$this->walletTx($o['customerId'],'cashback',$amount,$o['id'],'Cashback pesanan '.$o['code']);$this->notify([$o['customerId']],'order','Koin Zeta masuk','Cashback Rp'.number_format($amount,0,',','.').' masuk sebagai Koin Zeta dari pesanan '.$o['code'].'.',$o['id']);}
  }else{$n['cashbackEarned']=$o['cashbackEarned']??0;$n['cashbackCredited']=$o['cashbackCredited']??false;}
  if(empty($o['payoutDriverCredited']))$this->creditDriverPayout($n);
  if(empty($o['payoutMerchantCredited'])&&in_array($o['type']??'', ['food','market'],true))$this->creditMerchantPayout($n);
  // FIX 11: merchant yang dikredit saat bayar sudah dipotong reservasi
  // ongkir minimum (driver diasumsikan akan ditugaskan). Bila pesanan
  // ternyata selesai TANPA driver, kembalikan reservasi ke merchant
  // supaya total yang terdistribusi tetap sama dengan fare. Hanya saat
  // transisi ke completed — driverId masih bisa berubah sebelum itu.
  if($toCompleted&&!empty($o['payoutMerchantCredited'])&&empty($n['driverId'])&&in_array($o['type']??'', ['food','market'],true)){
   $akhir=self::payoutSplit($n,(int)$this->setting('driverMinFee',8000))['merchant'];
   $selisih=$akhir-(int)($n['payoutMerchantAmount']??0);
   if($selisih>0)$this->tambahPayoutMerchant($n,$selisih,'Penyesuaian payout '.($o['code']??$o['id']).' — pesanan selesai tanpa driver, reservasi ongkir minimum dikembalikan.');
  }
  if(($n['escrowState']??$o['escrowState']??'none')==='held')$n['escrowState']='released';
 }
 /** FIX 11: tambah kredit merchant untuk selisih (dipakai saat reservasi
  * ongkir minimum dikembalikan karena pesanan selesai tanpa driver). */
 private function tambahPayoutMerchant(array &$n,int $amount,string $note):void{
  if($amount<=0)return;
  $owners=$this->storeOwners($n);if(empty($owners))return;
  $row=$this->user($owners[0]);if($row===null)return;
  $p=json_decode($row['profile'],true);$p['zetaPayBalance']=(int)($p['zetaPayBalance']??0)+$amount;$this->saveUser($p);
  $this->walletTx($owners[0],'payout_merchant',$amount,$n['id'],$note);
  $n['payoutMerchantAmount']=(int)($n['payoutMerchantAmount']??0)+$amount;
 }
 private function creditMerchantPayout(array &$n,bool $reserveMinFee=false):void{
  if(!in_array($n['type']??'', ['food','market'],true)){$n['payoutMerchantCredited']=true;$n['payoutMerchantAmount']=0;return;}
  $amount=self::payoutSplit($n,(int)$this->setting('driverMinFee',8000),$reserveMinFee)['merchant'];
  if($amount<=0){$n['payoutMerchantCredited']=true;$n['payoutMerchantAmount']=0;return;}
  $owners=$this->storeOwners($n);
  if(empty($owners))return;
  $row=$this->user($owners[0]);
  if($row===null)return;
  $p=json_decode($row['profile'],true);$p['zetaPayBalance']=(int)($p['zetaPayBalance']??0)+$amount;$this->saveUser($p);
  $this->walletTx($owners[0],'payout_merchant',$amount,$n['id'],'Pembayaran '.$n['code'].' — '.($p['storeName']??$n['title']??''));
  $this->notify([$owners[0]],'order','Pembayaran masuk','Pembayaran Rp'.number_format($amount,0,',','.').' dari pesanan '.$n['code'].' masuk ke saldo ZetaPay Anda.',$n['id']);
  $n['payoutMerchantCredited']=true;$n['payoutMerchantAmount']=$amount;
 }
 /** v2.6.17 payout §6.2: kredit driver sebesar driverShare saat completed +
  * update roster (todayEarnings += driverShare, totalTrips += 1). Nominal 0
  * tetap menandai flag; trip tetap dihitung di roster meski bayarannya 0
  * (mis. ongkir gratis — driver tetap mengantar). */
 private function creditDriverPayout(array &$n):void{
  $amount=self::payoutSplit($n,(int)$this->setting('driverMinFee',8000))['driver'];$driverId=(string)($n['driverId']??'');
  $n['payoutDriverCredited']=true;$n['payoutDriverAmount']=$amount;
  if($driverId==='')return;
  if($amount>0){
   $row=$this->user($driverId);
   if($row!==null){$p=json_decode($row['profile'],true);$p['zetaPayBalance']=(int)($p['zetaPayBalance']??0)+$amount;$this->saveUser($p);
    $this->walletTx($driverId,'payout_driver',$amount,$n['id'],'Pembayaran antar '.$n['code']);
    $this->notify([$driverId],'order','Pembayaran antar masuk','Pembayaran antar Rp'.number_format($amount,0,',','.').' dari pesanan '.$n['code'].' masuk ke saldo ZetaPay Anda.',$n['id']);}
  }
  $roster=$this->get('zeta-drivers-v2',$driverId);
  if($roster!==null){$roster['todayEarnings']=(int)($roster['todayEarnings']??0)+$amount;$roster['totalTrips']=(int)($roster['totalTrips']??0)+1;$this->put('zeta-drivers-v2',$driverId,$roster);}
 }
 /** Payout manual admin (8 Des 2026, perbaikan admin #2): cairkan paksa
  * payout pesanan SELESAI yang nominalnya > 0 tapi flag kreditnya masih
  * false (macet — mis. data lama pra-flag payout, atau toko/driver tidak
  * ditemukan saat kredit otomatis berjalan). Memakai LOGIKA KREDIT YANG
  * SAMA (creditMerchantPayout / creditDriverPayout), admin saja, dan
  * idempotent: cek flag di DALAM transaksi BEGIN IMMEDIATE, jadi dua
  * panggilan bersamaan tidak bisa mengkredit ganda. */
 public function manualPayout(array $a,string $orderId,string $kind):array{
  self::require(self::admin($a),'Hanya admin yang dapat mencairkan payout manual.',403);
  self::require(in_array($kind,['merchant','driver'],true),'Jenis payout tidak valid.',422);
  $this->db->exec('BEGIN IMMEDIATE');
  try{
   $o=$this->get('zeta-orders-v2',$orderId);
   self::require($o!==null,'Pesanan tidak ditemukan.',422);
   self::require(($o['status']??'')==='completed','Payout manual hanya untuk pesanan selesai.',422);
   self::require(in_array($o['paymentState']??'', ['paid','cod'],true),'Pesanan belum dibayar.',422);
   $flag=$kind==='merchant'?'payoutMerchantCredited':'payoutDriverCredited';
   $amountField=$kind==='merchant'?'payoutMerchantAmount':'payoutDriverAmount';
   self::require(empty($o[$flag]),'Payout sudah dikredit sebelumnya.',409);
   if($kind==='driver')self::require(!empty($o['driverId']),'Pesanan ini tidak punya driver.',422);
   $n=$o;
   if($kind==='merchant')$this->creditMerchantPayout($n);else $this->creditDriverPayout($n);
   self::require(!empty($n[$flag]),'Payout tidak dapat dikredit (toko/driver tidak ditemukan).',422);
   $amount=(int)($n[$amountField]??0);
   self::require($amount>0,'Tidak ada payout untuk pesanan ini.',422);
   $this->put('zeta-orders-v2',$orderId,$n);
   $this->audit($a['id'],'payout-manual:'.$kind,$orderId);
   $this->db->exec('COMMIT');
   return ['orderId'=>$orderId,'code'=>$o['code']??$orderId,'kind'=>$kind,'amount'=>$amount];
  }catch(\Throwable $e){$this->db->exec('ROLLBACK');throw $e;}
 }
 /** v2.6.17 payout §6.3/§6.5: balikkan payout yang sudah dikredit — debit
  * merchant & driver sebesar nominal yang dulu dikreditkan, catat walletTx
  * reversal, set flag reversed di $n. Hanya bila sudah dikredit & belum
  * pernah dibalik; nominal 0 tidak menimbulkan transaksi. */
 private function reversePayout(array $o,array &$n,string $label):void{
  if(!empty($o['payoutMerchantCredited'])&&empty($o['payoutMerchantReversed'])&&((int)($o['payoutMerchantAmount']??0))>0){
   $owners=$this->storeOwners($o);$amount=(int)$o['payoutMerchantAmount'];
   if(!empty($owners)){
    $row=$this->user($owners[0]);
    if($row!==null){$p=json_decode($row['profile'],true);$p['zetaPayBalance']=(int)($p['zetaPayBalance']??0)-$amount;$this->saveUser($p);}
    $this->walletTx($owners[0],'payout_reversal_merchant',-$amount,$o['id'],$label.' '.$o['code'].' — penarikan pembayaran');
    $this->notify([$owners[0]],'order','Pembayaran ditarik','Pembayaran Rp'.number_format($amount,0,',','.').' dari pesanan '.$o['code'].' ditarik kembali ('.$label.').',$o['id']);
   }
   $n['payoutMerchantReversed']=true;
  }
  if(!empty($o['payoutDriverCredited'])&&empty($o['payoutDriverReversed'])&&((int)($o['payoutDriverAmount']??0))>0){
   $driverId=(string)($o['driverId']??'');$amount=(int)$o['payoutDriverAmount'];
   if($driverId!==''){
    $row=$this->user($driverId);
    if($row!==null){$p=json_decode($row['profile'],true);$p['zetaPayBalance']=(int)($p['zetaPayBalance']??0)-$amount;$this->saveUser($p);}
    $this->walletTx($driverId,'payout_reversal_driver',-$amount,$o['id'],$label.' '.$o['code'].' — penarikan pembayaran antar');
    $this->notify([$driverId],'order','Pembayaran antar ditarik','Pembayaran antar Rp'.number_format($amount,0,',','.').' dari pesanan '.$o['code'].' ditarik kembali ('.$label.').',$o['id']);
   }
   $n['payoutDriverReversed']=true;
  }
 }
 /** Kembalikan stok yang dikurangi saat pesanan dibuat (food/market). Dipanggil saat batal/kedaluwarsa, di dalam transaksi pemanggil. */
 private function restoreStock(array $order):void{
  foreach([['food','zeta-food-v2','foodDetails'],['market','zeta-products-v2','marketDetails']] as [$type,$key,$detail]){
   if(($order['type']??'')!==$type)continue;
   foreach($order[$detail]['items']??[] as $it){
    // v2.6.24 bundel: satu baris paket mengembalikan stok tiap item
    // bundel (qty per paket x jumlah paket).
    if(!empty($it['bundleId'])&&is_array($it['bundleItems']??null)){
     foreach($it['bundleItems'] as $bi){$pid=$bi['productId']??null;$q=(int)($bi['quantity']??0)*(int)($it['quantity']??0);if(!$pid||$q<=0)continue;$p=$this->get($key,$pid);if($p===null)continue;$p['stock']=(int)($p['stock']??0)+$q;$this->put($key,$pid,$p);}
     continue;
    }
    $pid=$it['productId']??null;$q=(int)($it['quantity']??0);if(!$pid||$q<=0)continue;
    // Varian paket (8 Des 2026): stok dikurangi per pcs saat order dibuat
    // (Hemat = 2 pcs/paket), jadi pengembalian harus per pcs juga —
    // kalau tidak, 2 pcs Hemat "hilang" dari stok setiap pembatalan.
    if($type==='market'&&($it['variant']??'')==='Paket Hemat (2x)')$q*=2;
    $p=$this->get($key,$pid);if($p===null)continue;$p['stock']=(int)($p['stock']??0)+$q;$this->put($key,$pid,$p);}
  }
 }
 /** Efek pembatalan, di dalam transaksi order(): kembalikan stok; bila sudah dibayar, kembalikan dana ke saldo ZetaPay + catat walletTx 'refund' + notifikasi pembeli. COD/belum bayar: tanpa refund. Escrow ditangani blok escrow di bawah (paid -> 'refunded', lainnya tetap). */
 private function cancelOrder(array $o,bool $wasPaid,int $amount,array &$n):void{
  $this->restoreStock($o);
  // v2.6.17 payout: balikkan kredit merchant (dan driver secara defensif)
  // sebelum refund pembeli, supaya uang tidak ganda.
  $this->reversePayout($o,$n,'Pembatalan');
  if(!$wasPaid)return;
  $buyerRow=$this->user($o['customerId']);
  if($buyerRow!==null){$bp=json_decode($buyerRow['profile'],true);$bp['zetaPayBalance']=(int)($bp['zetaPayBalance']??0)+$amount;$this->saveUser($bp);}
  $this->walletTx($o['customerId'],'refund',$amount,$o['id'],'Refund pembatalan '.$o['code']);
  $this->notify([$o['customerId']],'order','Pesanan '.$o['code'].' dibatalkan — refund diproses','Refund Rp'.number_format($amount,0,',','.').' masuk ke saldo ZetaPay Anda.',$o['id']);
 }
 /** Sapu pesanan pending yang belum dibayar melewati PAYMENT_DEADLINE_MINUTES: batal + kembalikan stok + notifikasi pembeli. Harus dipanggil di luar transaksi (membuka transaksinya sendiri; no-op murah bila tidak ada yang kedaluwarsa). Dipanggil dari patch() dan Zeta::bootstrap() (poll 4 detik). */
 public function expireUnpaidOrders():int{
  $rows=$this->db->query("SELECT payload FROM records WHERE collection='zeta-orders-v2'")->fetchAll(PDO::FETCH_COLUMN);
  $expired=[];foreach($rows as $p){$o=json_decode($p,true);if(!is_array($o))continue;if(($o['status']??'')==='pending'&&($o['paymentState']??'')==='pending'&&isset($o['createdAt'])&&(time()-strtotime($o['createdAt']))>self::PAYMENT_DEADLINE_MINUTES*60)$expired[]=$o;}
  if(!$expired)return 0;
  $this->db->exec('BEGIN IMMEDIATE');
  try{foreach($expired as $o){$this->restoreStock($o);$o['status']='cancelled';$o['cancelReason']='expired';self::pushHistory($o,'cancelled');$o['events']=array_merge($o['events']??[],[['at'=>gmdate('c'),'actor'=>'ZETA','action'=>'Dibatalkan otomatis: batas waktu bayar '.self::PAYMENT_DEADLINE_MINUTES.' menit habis']]);$this->put('zeta-orders-v2',$o['id'],$o);$this->notify([$o['customerId']],'order','Pesanan '.$o['code'].' dibatalkan otomatis','Batas waktu bayar '.self::PAYMENT_DEADLINE_MINUTES.' menit habis; stok dikembalikan.',$o['id']);}
   $this->db->exec('COMMIT');}catch(\Throwable $e){$this->db->exec('ROLLBACK');throw $e;}
  return count($expired);
 }
 /** Pilih mitra simulasi untuk dispatch otomatis dari roster zeta-drivers-v2:
  * terverifikasi, online (roster + peta ketersediaan), dan jenis
  * kendaraannya cocok (ride/food = motor, car = mobil, send/market = apa
  * saja). v2.6.24: BUKAN lagi "pertama yang lolos dalam urutan ID" —
  * dipilih yang beban aktifnya paling ringan (pesanan aktif paling
  * sedikit); bila seri, bergiliran round-robin lewat kursor
  * 'simDriverCursor' di zeta-settings-v1 (id driver terakhir yang
  * dipilih; kandidat berikutnya setelah kursor dalam urutan ID).
  * Kembalikan null bila tidak ada yang bisa ditugaskan — pesanan
  * dibiarkan tanpa driver daripada dikarang. */
 private function pickSimDriver(string $type,string $carClass='standard'):?array{
  $need=$type==='car'?'car':(($type==='ride'||$type==='food')?'motor':null);
  $avail=$this->all('zeta-driver-availability-v2');
  $active=[];foreach($this->all('zeta-orders-v2') as $o)if(!empty($o['driverId'])&&!in_array($o['status']??'', ['completed','cancelled'],true))$active[$o['driverId']]=($active[$o['driverId']]??0)+1;
  $eligible=[];
  foreach($this->all('zeta-drivers-v2') as $d){
   if(($d['isVerified']??false)===false)continue;
   if(($d['isOnline']??false)===false)continue;
   if(($avail[$d['id']]??null)===false)continue;
   if($need!==null&&($d['vehicleType']??'')!==$need)continue;
   // v2.6.24: order XL (MPV, 6 penumpang) hanya untuk driver bermobil MPV
   // (7 kursi). Sedan tidak bisa mengambilnya — pesanan dibiarkan tanpa
   // driver daripada dikarang.
   if($type==='car'&&$carClass==='xl'&&!preg_match('/avanza|innova|xenia|ertiga|veloz|xpander|livina|freed|serena|voxy|alphard|calya|sigra/i',($d['vehicleModel']??'')))continue;
   $eligible[$d['id']]=$d;
  }
  if(!$eligible)return null;
  $min=min(array_map(fn($d)=>$active[$d['id']]??0,$eligible));
  $candidates=array_values(array_filter($eligible,fn($d)=>($active[$d['id']]??0)===$min));
  usort($candidates,fn($x,$y)=>strcmp((string)$x['id'],(string)$y['id']));
  $cursor=(string)($this->get('zeta-settings-v1','simDriverCursor')['value']??'');
  $picked=$candidates[0];
  foreach($candidates as $c){if(strcmp((string)$c['id'],$cursor)>0){$picked=$c;break;}}
  $this->put('zeta-settings-v1','simDriverCursor',['id'=>'simDriverCursor','value'=>$picked['id'],'updatedAt'=>gmdate('c')]);
  return $picked;
 }
 /** Tugaskan mitra simulasi ke pesanan (mutasi array saja; penyimpanan dan
  * event "Pembaruan ..." dilakukan pemanggil). Tandai driverAutoAssigned
  * agar sapuan tahu kurir ini boleh dimajukan otomatis; pesanan yang
  * diambil driver manusia tidak pernah dimajukan simulasi. */
 private function autoAssignDriver(array &$o):bool{
  $d=$this->pickSimDriver($o['type']??'send',(string)($o['carClass']??'standard'));if($d===null)return false;
  $o['driverId']=$d['id'];$o['driverName']=$d['name'];
  $o['driverVehicle']=trim(($d['vehicleModel']??'').' ('.($d['vehiclePlate']??'').')',' ()');
  $o['status']='driver_assigned';$o['driverAutoAssigned']=true;return true;
 }
 /** Sapu dispatch simulasi (pola sama seperti expireUnpaidOrders(); dipanggil
  * dari patch() dan Zeta::bootstrap()): (a) pesanan berbayar yang siap
  * diantar tapi belum punya driver langsung ditugaskan ke mitra simulasi —
  * ini yang memperbaiki pesanan yang macet di 'pending' tanpa driver
  * (mis. resi live ZTA-SEND2611081667); (b) kurir simulasi yang sudah
  * menunggu >= SIM_DRIVER_STEP_SECONDS di langkahnya dimajukan selangkah
  * (driver_assigned -> driver_arrived -> in_transit); (c) v2.6.24: kurir
  * simulasi yang macet di in_transit >= SIM_IN_TRANSIT_TIMEOUT_SECONDS
  * diselesaikan otomatis beserta efek samping penyelesaian (cashback +
  * payout via applyCompletionEffects()), supaya drivernya bebas di-match
  * lagi — penyelesaian tetap menunggu konfirmasi terima pembeli untuk
  * pesanan yang belum kedaluwarsa. Tidak menyentuh pesanan belum bayar,
  * pesanan final, atau pesanan yang drivernya manusia
  * (driverAutoAssigned kosong). */
 public function dispatchSimulatedOrders():int{
  $todo=[];
  foreach($this->all('zeta-orders-v2') as $o){
   if(in_array($o['status']??'', ['completed','cancelled'],true))continue;
   if(empty($o['driverId'])&&in_array($o['paymentState']??'pending',['paid','cod'],true)){
    $ready=(in_array($o['type']??'', ['ride','car','send'],true)&&($o['status']??'')==='pending')
     ||(($o['type']??'')==='food'&&($o['status']??'')==='food_ready')
     ||(($o['type']??'')==='market'&&($o['status']??'')==='packed');
    if($ready&&in_array('driver_assigned',self::TRANSITIONS[$o['type']??''][$o['status']]??[],true))$todo[]=['assign',$o,null];
   }elseif(!empty($o['driverAutoAssigned'])&&in_array($o['status']??'', ['driver_assigned','driver_arrived'],true)){
    $next=$o['status']==='driver_assigned'?'driver_arrived':'in_transit';
    $at=null;foreach(array_reverse($o['events']??[]) as $ev){if(str_starts_with($ev['action']??'', 'Pembaruan '.$o['status'].' ')){$at=strtotime($ev['at']??'');break;}}
    if($at&&(time()-$at)>=self::SIM_DRIVER_STEP_SECONDS)$todo[]=['advance',$o,$next];
   }elseif(!empty($o['driverAutoAssigned'])&&($o['status']??'')==='in_transit'){
    // v2.6.24: kurir simulasi yang macet di in_transit melewati batas
    // waktu diselesaikan otomatis supaya tidak menyumbat matching
    // selamanya. Hanya simulasi + kedaluwarsa; pesanan nyata (driver
    // manusia) tidak disentuh. Fallback ke statusHistory bila tidak ada
    // event 'Pembaruan in_transit'.
    $at=null;foreach(array_reverse($o['events']??[]) as $ev){if(str_starts_with($ev['action']??'', 'Pembaruan in_transit ')){$at=strtotime($ev['at']??'');break;}}
    if($at===null){foreach(array_reverse($o['statusHistory']??[]) as $h){if(($h['status']??'')==='in_transit'){$at=strtotime($h['at']??'');break;}}}
    if($at&&(time()-$at)>=self::SIM_IN_TRANSIT_TIMEOUT_SECONDS)$todo[]=['complete',$o,null];
   }
  }
  if(!$todo)return 0;
  $changed=0;
  $this->db->exec('BEGIN IMMEDIATE');
  try{foreach($todo as [$kind,$o,$next]){
   if($kind==='assign'){
    $n=$o;if(!$this->autoAssignDriver($n))continue;self::pushHistory($n,'driver_assigned');
    $n['events']=array_merge($o['events']??[],[['at'=>gmdate('c'),'actor'=>'ZETA','action'=>'Pembaruan driver_assigned / '.($o['paymentState']??'paid')]]);
    $this->put('zeta-orders-v2',$n['id'],$n);
    $this->notify([$n['driverId']],'order','Pesanan baru untuk Anda','Pesanan '.$o['code'].' ditugaskan kepada Anda.',$o['id']);
    $this->notify([$o['customerId']??null],'order','Pesanan '.$o['code'].' driver menerima pesanan','Status pesanan Anda berubah menjadi driver menerima pesanan.',$o['id']);
   }elseif($kind==='advance'){
    $n=$o;$n['status']=$next;self::pushHistory($n,$next);
    $n['events']=array_merge($o['events']??[],[['at'=>gmdate('c'),'actor'=>'ZETA','action'=>'Pembaruan '.$next.' / '.($o['paymentState']??'paid')]]);
    $this->put('zeta-orders-v2',$n['id'],$n);
    $label=['driver_arrived'=>'driver tiba','in_transit'=>'dalam perjalanan'][$next];
    $this->notify([$o['customerId']??null],'order','Pesanan '.$o['code'].' '.$label,'Status pesanan Anda berubah menjadi '.$label.'.',$o['id']);
   }else{
    // v2.6.24 'complete': pesanan simulasi macet di in_transit -> selesai
    // otomatis beserta efek samping penyelesaian (cashback + payout +
    // escrow released) via applyCompletionEffects(), supaya driver bebas.
    $n=$o;$n['status']='completed';self::pushHistory($n,'completed');
    $n['events']=array_merge($o['events']??[],[['at'=>gmdate('c'),'actor'=>'ZETA','action'=>'Pembaruan completed / '.($o['paymentState']??'paid')]]);
    $this->applyCompletionEffects($n,$o);
    $this->put('zeta-orders-v2',$n['id'],$n);
    $this->notify([$o['customerId']??null],'order','Pesanan '.$o['code'].' selesai','Pesanan Anda diselesaikan otomatis karena kurir menunggu konfirmasi terima terlalu lama.',$o['id']);
   }
   $changed++;
  }$this->db->exec('COMMIT');}catch(\Throwable $e){$this->db->exec('ROLLBACK');throw $e;}
  return $changed;
 }
 /** Sapu harian flash sale (Asia/Jakarta): bila hari tersimpan bukan hari ini, kuota semua item kembali penuh. Pola sama seperti expireUnpaidOrders(); dipanggil dari patch(). */
 public function resetFlashSaleDay():int{
  $today=(new \DateTimeImmutable('now',new \DateTimeZone('Asia/Jakarta')))->format('Y-m-d');
  $stale=[];foreach($this->all('zeta-flash-sale-v1') as $it)if(($it['day']??'')!==$today)$stale[]=$it;
  if(!$stale)return 0;
  $this->db->exec('BEGIN IMMEDIATE');
  try{foreach($stale as $it){$it['day']=$today;$it['quotaLeft']=(int)($it['quotaTotal']??0);$this->put('zeta-flash-sale-v1',$it['id'],$it);}$this->db->exec('COMMIT');}catch(\Throwable $e){$this->db->exec('ROLLBACK');throw $e;}
  return count($stale);
 }
 /** Bagi jumlah (diskon promo / koin) proporsional menurut pangsa subtotal tiap toko; sisa pembulatan ke toko dengan subtotal terbesar. */
 private function splitProportional(int $total,array $subs):array{
  $out=[];foreach($subs as $sid=>$_)$out[$sid]=0;$sum=array_sum($subs);
  if($total<=0||$sum<=0)return $out;
  foreach($subs as $sid=>$ss)$out[$sid]=(int)round($total*$ss/$sum);
  $rem=$total-array_sum($out);if($rem!==0){$largest=array_keys($subs,max($subs))[0];$out[$largest]+=$rem;}
  return $out;
 }
 private function returnCase(array $a,string $id,?array $o,array $n):array {
  $admin=self::admin($a);
  if(!$o){
   $order=$this->get('zeta-orders-v2',$n['orderId']??'');self::require($order!==null,'Pesanan tidak ditemukan.',422);
   self::require(($order['customerId']??'')===$a['id'],'Retur hanya bisa diajukan pemilik pesanan.',403);
   self::require(in_array($order['type']??'', ['market','food']),'Retur hanya untuk pesanan barang atau makanan.',422);
   self::require(in_array($order['status']??'', ['completed','cancelled']),'Retur hanya untuk pesanan selesai atau dibatalkan setelah bayar.',422);
   self::require(in_array($order['paymentState']??'', ['paid','cod']),'Retur dengan refund hanya untuk pesanan yang sudah dibayar.',422);
   if(($order['status']??'')==='cancelled'){
    // Pesanan batal berbayar: alur batal (#2) sudah merefund (escrow 'refunded') -> tolak; bila escrow masih 'held' (legacy, refund batal tidak terjadi) -> boleh diajukan, persetujuan tetap mengkredit pembeli.
    self::require(($order['paymentState']??'')==='paid','Pesanan COD yang dibatalkan tidak ada pembayaran untuk direfund.',422);
    self::require(($order['escrowState']??'')!=='refunded','Pesanan ini sudah direfund saat pembatalan.',422);
   }else{
    // completed + paid: escrow harus held/released; completed + COD: escrow 'none' (tidak pernah ditahan) juga boleh.
    self::require(($order['paymentState']??'')==='paid'?in_array($order['escrowState']??'released',['held','released']):in_array($order['escrowState']??'none',['none','held','released']),'Pesanan ini sudah direfund.',422);
   }
   self::require(in_array($n['reason']??'', self::RETURN_REASONS),'Alasan retur tidak valid.',422);
   $desc=trim($n['description']??'');self::require(mb_strlen($desc)>=3&&mb_strlen($desc)<=1000,'Deskripsi retur 3-1000 karakter.',422);
   if(!empty($n['photo']??''))$this->image($n['photo']);
   foreach($this->all('zeta-returns-v2') as $r){self::require(!(($r['orderId']??'')===($order['id'])&&($r['status']??'')==='open'),'Masih ada pengajuan retur yang terbuka untuk pesanan ini.',422);self::require(!(($r['orderId']??'')===($order['id'])&&($r['status']??'')==='approved'),'Pesanan ini sudah direfund.',422);}
   $n['buyerId']=$a['id'];$n['sellerId']=$order['storeIds'][0]??'';$n['refundAmount']=(int)$order['fare'];$n['status']='open';$n['decisionNote']='';$n['createdAt']=gmdate('c');unset($n['decidedAt']);
   $this->notify($this->storeOwners($order),'return','Pengajuan retur baru','Pembeli mengajukan retur untuk '.$order['code'].'.',$order['id'],$n['id']);
   return $n;
  }
  $order=$this->get('zeta-orders-v2',$o['orderId']??'');self::require($order!==null,'Pesanan tidak ditemukan.',422);
  self::require($admin||in_array($a['storeId']??'', $order['storeIds']??[],true),'Keputusan retur hanya oleh penjual toko atau admin.',403);
  self::require(($o['status']??'')==='open','Pengajuan retur sudah diputuskan.',422);
  self::require(in_array($n['status']??'', ['approved','rejected']),'Keputusan retur tidak valid.',422);
  foreach(['id','orderId','buyerId','sellerId','reason','description','photo','refundAmount','createdAt'] as $f)self::require(($n[$f]??null)===($o[$f]??null),'Detail retur tidak boleh diubah.',422);
  $note=trim($n['decisionNote']??'');self::require(mb_strlen($note)>=3&&mb_strlen($note)<=500,'Catatan keputusan 3-500 karakter.',422);
  $n['decisionNote']=$note;$n['decidedAt']=gmdate('c');
  if($n['status']==='approved'){
   $buyer=$this->user($o['buyerId']);self::require($buyer!==null,'Pembeli tidak ditemukan.',422);
   $p=json_decode($buyer['profile'],true);$p['zetaPayBalance']+=(int)$o['refundAmount'];$this->saveUser($p);
   $this->walletTx($o['buyerId'],'refund',(int)$o['refundAmount'],$o['orderId'],'Refund retur '.$order['code'].'');
   // v2.6.17 payout: balikkan payout merchant & driver yang sudah dikredit.
   $this->reversePayout($order,$order,'Retur');
   $order['escrowState']='refunded';$this->put('zeta-orders-v2',$order['id'],$order);
  }
  $this->notify([$o['buyerId']],'return',$n['status']==='approved'?'Retur disetujui':'Retur ditolak',($n['status']==='approved'?'Refund Rp'.number_format((int)$o['refundAmount'],0,',','.') .' masuk ke saldo ZetaPay Anda.':'Retur untuk '.$order['code'].' ditolak: '.$note),$o['orderId'],$o['id']);
  return $n;
 }
 // shortcut: jarak Haversine × 1,3, bukan rute jalan; upgrade saat ada routing API (OSRM/Google Maps).
 public static function distance(array $p,array $q):float {
  foreach([$p,$q] as $c)self::require(isset($c['lat'],$c['lng'])&&is_numeric($c['lat'])&&is_numeric($c['lng'])&&$c['lat']>=-11.5&&$c['lat']<=6.5&&$c['lng']>=94&&$c['lng']<=142,'Pilih koordinat Indonesia yang valid.',422);
  $r=M_PI/180;$h=sin(($q['lat']-$p['lat'])*$r/2)**2+cos($p['lat']*$r)*cos($q['lat']*$r)*sin(($q['lng']-$p['lng'])*$r/2)**2;return 6371*2*asin(sqrt(min(1,$h)))*1.3;
 }
 public static function fare(string $type,float $d,float $w=1,string $carClass='standard'):float {return match($type){'ride'=>9000+round(max(0,$d-2)*2500),'car'=>($carClass==='xl'?27000+round(max(0,$d-2)*7500):18000+round(max(0,$d-2)*5000)),'food'=>8000+round(max(0,$d-3)*2000),'send'=>10000+round(max(0,$d-3)*2500)+round(max(0,$w-1)*2000),default=>0};}
 /** Pembayaran pesanan HANYA lewat endpoint ini (POST /api/pay ->
  * Zeta::pay). Patch dari browser tidak boleh mengubah paymentState /
  * escrowState (lihat order(..., $viaPay=false)). Logika bayar SAMA
  * seperti blok paymentState di order(): voucher, diskon, fare, potong
  * saldo zetapay + walletTx, set paid/cod, escrow dihitung server.
  * Kembalikan order yang sudah ter-update (controller menambahkan
  * snapshot). */
 public function payOrder(array $a,string $orderId,string $method,?string $voucherId=null):array{
  self::require(in_array($method,['qris','transfer','cod','zetapay'],true),'Metode tidak valid.',422);
  $this->expireUnpaidOrders();
  $o=$this->get('zeta-orders-v2',$orderId);
  self::require($o!==null,'Pesanan tidak ditemukan.',422);
  self::require(self::admin($a)||($o['customerId']??'')===$a['id'],'Pembayaran hanya oleh pemilik pesanan.',403);
  self::require(($o['status']??'')!=='cancelled','Pesanan sudah dibatalkan.',409);
  self::require(($o['paymentState']??'pending')==='pending','Pembayaran sudah selesai.',409);
  if(isset($o['createdAt'])&&(time()-strtotime($o['createdAt']))>self::PAYMENT_DEADLINE_MINUTES*60){$this->expireUnpaidOrders();self::require(false,'Pesanan dibatalkan otomatis: batas waktu bayar '.self::PAYMENT_DEADLINE_MINUTES.' menit sudah habis.',422);}
  $n=$o;$n['paymentMethod']=$method;$n['voucherId']=$voucherId;$n['paymentState']='paid';
  $this->db->exec('BEGIN IMMEDIATE');
  try{
   $n=$this->order($a,$o,$n,true);
   // Samakan jejak timeline dengan alur bayar lama (client settleOrder).
   $n['events'][]=['at'=>gmdate('c'),'actor'=>$a['name'],'action'=>$method==='cod'?'COD dikonfirmasi':'Pembayaran Berhasil ('.$method.')'];
   $this->put('zeta-orders-v2',$n['id'],$n);
   $this->audit($a['id'],'bayar:zeta-orders-v2',$n['id']);
   $this->db->exec('COMMIT');
  }catch(\Throwable $e){$this->db->exec('ROLLBACK');throw $e;}
  return $n;
 }
 private function order(array $a,?array $o,array $n,bool $viaPay=false):array {
  $admin=self::admin($a);
  if(!$o){
   self::require(in_array($n['type']??'',['food','market','ride','car','send']),'Layanan tidak valid.',422);
   // v2.6 tip: hanya ride/car/send; bilangan bulat kelipatan Rp500, maks Rp50.000; market/food ditolak.
   $tip=0;if(!empty($n['tip'])){self::require(in_array($n['type'],['ride','car','send']),'Tip hanya untuk layanan perjalanan dan kirim barang.',422);self::require(is_int($n['tip'])&&$n['tip']>=0&&$n['tip']<=50000&&$n['tip']%500===0,'Tip harus kelipatan Rp500, maksimal Rp50.000.',422);$tip=(int)$n['tip'];}
   if(in_array($n['type'],['ride','car','send']))$n['tip']=$tip;else unset($n['tip']);
   $n['customerId']=$admin?($n['customerId']??$a['id']):$a['id'];$u=$this->user($n['customerId']);self::require($u!==null,'Pembeli tidak ditemukan.',422);$customer=json_decode($u['profile'],true);$n['customerName']=$customer['name'];$n['customerPhone']=$customer['phone'];
   $n['status']='pending';$n['paymentState']='pending';$n['escrowState']='none';$n['createdAt']=gmdate('c');$n['discount']=0;unset($n['driverId'],$n['driverName'],$n['driverVehicle'],$n['review'],$n['voucherId'],$n['decisions']);$n['events']=[['at'=>gmdate('c'),'actor'=>$a['name'],'action'=>'Pesanan dibuat melalui CI4']];$n['statusHistory']=[['status'=>'pending','at'=>gmdate('c')]];$n['cashbackEarned']=0;$n['cashbackCredited']=false;$n['payoutMerchantCredited']=false;$n['payoutMerchantAmount']=0;$n['payoutDriverCredited']=false;$n['payoutDriverAmount']=0;$n['payoutMerchantReversed']=false;$n['payoutDriverReversed']=false;
   $subtotal=0;$stores=[];$foodSplit=false;
   if(in_array($n['type'],['food','market'])){
    $key=$n['type']==='food'?'zeta-food-v2':'zeta-products-v2';$detail=$n['type']==='food'?'foodDetails':'marketDetails';$items=$n[$detail]['items']??[];self::require(is_array($items)&&count($items)>0,'Keranjang kosong.',422);
    $catalog=$this->all($key);$snapshots=[];
    foreach($items as $item){self::require(is_array($item),'Item keranjang tidak valid.',422);$q=$item['quantity']??0;self::require(is_int($q)&&$q>0,'Jumlah harus bilangan bulat positif.',422);
     // v2.6.24 bundel: satu baris paket seharga bundlePrice (kontrak dengan
     // klien: item membawa bundleId). Validasi: bundel ada, isActive,
     // harga yang ditagih = bundlePrice, tiap item bundel ada + stok cukup
     // (qty x qty bundel); stok dikurangi seperti item biasa. Dicatat di
     // order sebagai satu baris: bundleId + bundleName + bundleItems.
     if(!empty($item['bundleId'])){
      $bundleId=(string)$item['bundleId'];$bundle=$this->get('zeta-bundles-v1',$bundleId);
      self::require($bundle!==null,'Bundel tidak ditemukan.',422);
      self::require(($bundle['isActive']??false)===true,'Bundel tidak aktif.',422);
      self::require(is_array($bundle['items']??null)&&count($bundle['items'])>0,'Bundel tidak berisi produk.',422);
      self::require(empty($item['flashSaleId']),'Flash sale tidak berlaku untuk bundel.',422);
      if(isset($item['price']))self::require((int)$item['price']===(int)($bundle['bundlePrice']??0),'Harga bundel tidak sesuai.',422);
      $bundleStore=(string)($bundle['storeId']??'');self::require($bundleStore!=='','Bundel tidak punya toko.',422);
      $bundleContents=[];
      foreach($bundle['items']??[] as $bi){
       $bq=(int)($bi['quantity']??0);self::require($bq>0,'Jumlah produk bundel tidak valid.',422);
       $pid=(string)($bi['productId']??'');$p=$catalog[$pid]??null;
       self::require($p!==null,'Produk bundel tidak ditemukan.',422);
       self::require((($p['sellerId']??$p['restaurantId']??''))===$bundleStore,'Produk bundel bukan dari toko bundel.',422);
       $need=$bq*$q;self::require((int)($p['stock']??0)>=$need,'Stok tidak mencukupi.',422);
       $p['stock']-=$need;$catalog[$pid]=$p;$this->put($key,$pid,$p);
       $bundleContents[]=['productId'=>$pid,'name'=>$p['name'],'quantity'=>$bq];
      }
      $unitPrice=(int)$bundle['bundlePrice'];$subtotal+=$unitPrice*$q;$stores[]=$bundleStore;
      $snapshots[]=['bundleId'=>$bundleId,'bundleName'=>$bundle['name'],'name'=>$bundle['name'],'price'=>$unitPrice,'quantity'=>$q,'bundleItems'=>$bundleContents];
      continue;
     }
     $matches=array_values(array_filter($catalog,fn($p)=>isset($item['productId'])?$p['id']===$item['productId']:($p['name']===$item['name']&&in_array($p['restaurantId']??$p['sellerId'],$n['storeIds']??[],true))));
     // v2.6.24: nama produk ambigu di beberapa toko — bila harga kiriman
     // klien cocok dengan tepat satu kandidat, pakai itu (perbaikan
     // trivial edge case 422 "namanya ambigu"); bila tetap != 1, 422.
     if(count($matches)>1&&isset($item['price'])){$byPrice=array_values(array_filter($matches,fn($p)=>(int)$p['price']===(int)$item['price']));if(count($byPrice)===1)$matches=$byPrice;}
     self::require(count($matches)===1,'Produk tidak ditemukan atau namanya ambigu.',422);$p=$matches[0];
     // Varian paket (market saja, 8 Des 2026): harga satuan + kebutuhan stok
     // dihitung dari LABEL varian + harga katalog — harga kiriman klien
     // tidak pernah dipercaya. Hemat (2x) = 2 pcs per paket @ 2×harga − 10%;
     // Gift Box = 1 pcs + Rp15.000/paket; Reguler = harga katalog.
     $variant='Paket Reguler';$pcsPerUnit=1;
     if($n['type']==='market'&&!empty($item['variant'])){$variant=(string)$item['variant'];self::require(in_array($variant,['Paket Reguler','Paket Hemat (2x)','Gift Box Spesial'],true),'Varian tidak dikenal.',422);if($variant==='Paket Hemat (2x)')$pcsPerUnit=2;}
     self::require($p['stock']>=$q*$pcsPerUnit,'Stok tidak mencukupi.',422);$p['stock']-=$q*$pcsPerUnit;$catalog[$p['id']]=$p;$this->put($key,$p['id'],$p);
     // v2.6 flash sale (market saja): harga promo menggantikan harga katalog; kuota berkurang per jumlah beli. Tanpa flashSaleId, harga tetap harga katalog meski produknya sedang flash sale.
     $unitPrice=(int)$p['price'];$flashId=null;
     if($variant==='Paket Hemat (2x)')$unitPrice=(int)round(2*(int)$p['price']*0.9);
     elseif($variant==='Gift Box Spesial')$unitPrice=(int)$p['price']+15000;
     if($n['type']==='market'&&!empty($item['flashSaleId'])){self::require($variant==='Paket Reguler','Flash sale tidak berlaku untuk varian paket.',422);$flashId=(string)$item['flashSaleId'];$flash=$this->get('zeta-flash-sale-v1',$flashId);self::require($flash!==null,'Flash sale tidak ditemukan.',422);self::require(($flash['productId']??'')===$p['id'],'Flash sale tidak sesuai produk.',422);$today=(new \DateTimeImmutable('now',new \DateTimeZone('Asia/Jakarta')))->format('Y-m-d');self::require(($flash['day']??'')===$today,'Flash sale sudah berakhir hari ini.',422);self::require((int)($flash['quotaLeft']??0)>=$q,'Kuota flash sale habis.',422);$promoPrice=(int)($flash['promoPrice']??0);self::require($promoPrice>0&&$promoPrice<(int)$p['price'],'Harga flash sale tidak valid.',422);$unitPrice=$promoPrice;$flash['quotaLeft']=(int)$flash['quotaLeft']-$q;$this->put('zeta-flash-sale-v1',$flashId,$flash);}
     $subtotal+=$unitPrice*$q;$stores[]=$p['restaurantId']??$p['sellerId'];$snap=['productId'=>$p['id'],'name'=>$p['name'],'price'=>$unitPrice,'quantity'=>$q];if($n['type']==='market')$snap['variant']=$variant;if($flashId!==null)$snap['flashSaleId']=$flashId;$snapshots[]=$snap;
    }$n[$detail]['items']=$snapshots;$n['storeIds']=array_values(array_unique($stores));
    // shortcut: koordinat pickup makanan dari hash ID toko di sekitar Menteng, bukan lokasi asli; upgrade saat ada data koordinat toko.
    if($n['type']==='food'){
     if(count($n['storeIds'])===1){$hash=array_sum(array_map('ord',str_split($n['storeIds'][0])));$n['pickupCoordinates']=['lat'=>-6.1953+($hash%9)*.001,'lng'=>106.8322+($hash%7)*.001];}
     else{
      // v2.6.24: food multi-resto dipecah seperti market — satu pesanan per
      // resto dengan groupId/groupIndex/groupCount yang sama (penolakan 422
      // "Satu pesanan makanan hanya satu restoran" dihapus). Tiap pesanan
      // mendapat pickup/distance/fare/subtotal/cashbackBase sendiri; promo
      // checkout (ZETAPROMO/DISKON50) tidak memotong tarif food di sini
      // (sama seperti sebelumnya — diskon food hanya lewat voucher saat
      // bayar). Satu resto tetap lewat jalur lama di atas (identik).
      $foodSplit=true;
      $storeSubs=[];$storeItems=[];foreach($snapshots as $i=>$snap){$sid=$stores[$i];$storeSubs[$sid]=($storeSubs[$sid]??0)+(int)$snap['price']*$snap['quantity'];$storeItems[$sid][]=$snap;}
      $storeIds=array_values(array_keys($storeSubs));
      $groupId='group-'.bin2hex(random_bytes(8));$groupCount=count($storeIds);$ms=(int)(microtime(true)*1000);$dayCode=(new \DateTimeImmutable('now',new \DateTimeZone('Asia/Jakarta')))->format('ymd');$base=$n;$idx=0;
      foreach($storeIds as $sid){$idx++;
       $hash=array_sum(array_map('ord',str_split($sid)));$pickup=['lat'=>-6.1953+($hash%9)*.001,'lng'=>106.8322+($hash%7)*.001];
       $d=self::distance($pickup,$n['destinationCoordinates']??[]);self::require($d>=.05&&$d<=30,'Jarak harus berbeda dan maksimal 30 km.',422);
       $fare=(int)($storeSubs[$sid]+self::fare('food',$d));
       // Judul tiap saudara memakai nama restonya sendiri — bukan judul
       // gabungan "ZetaFood: N resto" untuk semua (nama resto dari
       // katalog; jatuh ke nama item pertama bila tidak ada).
       $restoName=$catalog[$storeItems[$sid][0]['productId']??'']['restaurantName']??null;
       $title='ZetaFood: '.($restoName?:($storeItems[$sid][0]['name']??'Pesanan Makanan'));
       if($idx===1){$n['storeIds']=[$sid];$n['foodDetails']['items']=$storeItems[$sid];$n['fare']=$fare;$n['subtotal']=$storeSubs[$sid];$n['cashbackBase']=$storeSubs[$sid];$n['distanceKm']=$d;$n['pickupCoordinates']=$pickup;$n['groupId']=$groupId;$n['groupIndex']=1;$n['groupCount']=$groupCount;$n['title']=$title;unset($n['promoCode']);}
       else{$sib=$base;$sib['id']='ord-'.($ms+$idx);$sib['code']='FOOD-'.$dayCode.'-'.random_int(1000,9999);$sib['storeIds']=[$sid];$sib['foodDetails']['items']=$storeItems[$sid];$sib['fare']=$fare;$sib['subtotal']=$storeSubs[$sid];$sib['cashbackBase']=$storeSubs[$sid];$sib['distanceKm']=$d;$sib['pickupCoordinates']=$pickup;$sib['groupId']=$groupId;$sib['groupIndex']=$idx;$sib['groupCount']=$groupCount;$sib['title']=$title;unset($sib['promoCode']);$this->put('zeta-orders-v2',$sib['id'],$sib);}
      }
     }
    }
   }else $n['storeIds']=[];
   // v2.6.16: judul default bila klien tidak mengirim title — order tanpa title meruntuhkan OrdersPanel/PaymentDemo (.replace di undefined). Format ikut UI.
   if(empty($n['title'])||!is_string($n['title']))$n['title']=match($n['type']??''){
    'food'=>'ZetaFood: '.($snapshots[0]['name']??'Pesanan Makanan'),
    'market'=>'ZetaMarket: '.($snapshots[0]['name']??'Pesanan Belanja'),
    'ride'=>'Perjalanan ZetaRide (Motor)','car'=>'Perjalanan ZetaCar (Mobil)',
    'send'=>'ZetaSend: '.($n['packageDetails']['packageType']??'Paket'),
    default=>'Pesanan Zeta'};
   if($n['type']!=='market'&&!$foodSplit){$d=self::distance($n['pickupCoordinates']??[],$n['destinationCoordinates']??[]);self::require($d>=.05&&$d<=30,'Jarak harus berbeda dan maksimal 30 km.',422);$n['distanceKm']=$d;$w=$n['packageDetails']['weightKg']??1;self::require(is_numeric($w)&&$w>0,'Berat paket tidak valid.',422);$baseFare=self::fare($n['type'],$d,$w,(string)($n['carClass']??'standard'));
    // v2.6.24 transportasi: kode promo ZETAPROMO/DISKON50 (sama seperti
    // market) memotong tarif dasar; tip tidak ikut dipotong. Kode tak
    // dikenal diabaikan. Diskon tercatat di $n['discount'].
    $promo=strtoupper(trim((string)($n['promoCode']??'')));$promoDiscount=0;
    if(in_array($n['type'],['ride','car','send'],true)){$promoDiscount=match($promo){'ZETAPROMO'=>min(10000,(int)$baseFare),'DISKON50'=>(int)round($baseFare*.5),default=>0};}
    $n['fare']=max(0,$subtotal+$baseFare+$tip-$promoDiscount);$n['discount']=$promoDiscount;if($promoDiscount>0)$n['promoCode']=$promo;else unset($n['promoCode']);
    $n['subtotal']=$n['type']==='food'?$subtotal:0;$n['cashbackBase']=$n['type']==='food'?$subtotal:max(0,(int)$baseFare-$promoDiscount);}elseif($n['type']==='market'){
    $choice=$n['checkout']??[];$shipType=($choice['shippingType']??'reguler')==='instant'?'instant':'reguler';$n['distanceKm']=0;
    $storeSubs=[];$storeItems=[];foreach($snapshots as $i=>$snap){$sid=$stores[$i];$storeSubs[$sid]=($storeSubs[$sid]??0)+(int)$snap['price']*$snap['quantity'];$storeItems[$sid][]=$snap;}
    $storeIds=array_values(array_keys($storeSubs));$storeShip=[];foreach($storeSubs as $sid=>$ss){$sh=$shipType==='instant'?20000:12000;if($ss>=30000)$sh-=12000;$storeShip[$sid]=$sh;}
    $promo=strtoupper($choice['promoCode']??'');
    if(count($storeIds)===1){
     // Satu toko: hitungan sama persis seperti sebelumnya (tanpa groupId).
     $shipping=$storeShip[$storeIds[0]];$promoDiscount=match($promo){'ZETAPROMO'=>min(10000,$subtotal),'DISKON50'=>round($subtotal*.5),'GRATISONGKIR'=>$shipping,default=>0};
     $coins=!empty($choice['useCoins'])?min(2500,$customer['zetaPoints']??0,$subtotal):0;
     if($coins){$customer['zetaPoints']-=$coins;$this->saveUser($customer);}
     $n['fare']=max(0,$subtotal-$promoDiscount-$coins+$shipping);$n['subtotal']=$subtotal;$n['cashbackBase']=max(0,$subtotal-($promo==='GRATISONGKIR'?0:(int)$promoDiscount)-(int)$coins);
    }else{
     // v2.6 pecah toko: satu pesanan per toko. Diskon promo + koin dibagi proporsional menurut pangsa subtotal tiap toko (sisa pembulatan ke toko terbesar); GRATISONGKIR adalah diskon ongkir, bukan diskon barang, jadi tidak mengurangi cashbackBase.
     $promoDiscount=match($promo){'ZETAPROMO'=>min(10000,$subtotal),'DISKON50'=>(int)round($subtotal*.5),'GRATISONGKIR'=>array_sum($storeShip),default=>0};
     $coins=!empty($choice['useCoins'])?min(2500,$customer['zetaPoints']??0,$subtotal):0;
     if($coins){$customer['zetaPoints']-=$coins;$this->saveUser($customer);}
     $promoShares=$this->splitProportional((int)$promoDiscount,$storeSubs);$coinsShares=$this->splitProportional((int)$coins,$storeSubs);
     $groupId='group-'.bin2hex(random_bytes(8));$groupCount=count($storeIds);$ms=(int)(microtime(true)*1000);$dayCode=(new \DateTimeImmutable('now',new \DateTimeZone('Asia/Jakarta')))->format('ymd');$base=$n;$idx=0;
     foreach($storeIds as $sid){$idx++;$goodsPromo=$promo==='GRATISONGKIR'?0:$promoShares[$sid];$cbBase=max(0,$storeSubs[$sid]-$goodsPromo-$coinsShares[$sid]);$fare=max(0,$storeSubs[$sid]-$promoShares[$sid]-$coinsShares[$sid]+$storeShip[$sid]);
      if($idx===1){$n['storeIds']=[$sid];$n['marketDetails']['items']=$storeItems[$sid];$n['fare']=$fare;$n['subtotal']=$storeSubs[$sid];$n['cashbackBase']=$cbBase;$n['groupId']=$groupId;$n['groupIndex']=1;$n['groupCount']=$groupCount;}
      else{$sib=$base;$sib['id']='ord-'.($ms+$idx);$sib['code']='MKT-'.$dayCode.'-'.random_int(1000,9999);$sib['storeIds']=[$sid];$sib['marketDetails']['items']=$storeItems[$sid];$sib['fare']=$fare;$sib['subtotal']=$storeSubs[$sid];$sib['cashbackBase']=$cbBase;$sib['groupId']=$groupId;$sib['groupIndex']=$idx;$sib['groupCount']=$groupCount;$this->put('zeta-orders-v2',$sib['id'],$sib);}
     }
    }
   }
   return $n;
  }
  self::require(self::owns($a,$o));
  // Pesanan yang dibatalkan otomatis karena batas waktu bayar: tolak perubahan apa pun dengan pesan yang jelas.
  if(($o['status']??'')==='cancelled'&&($o['cancelReason']??'')==='expired')self::require(false,'Pesanan dibatalkan otomatis: batas waktu bayar '.self::PAYMENT_DEADLINE_MINUTES.' menit sudah habis.',422);
  // Pertahanan lapis kedua bila order() dicapai tanpa sapuan patch()/bootstrap: batalkan dulu lalu tolak. Di dalam transaksi patch(), put() ini ikut rollback saat require() melempar; sapuan expireUnpaidOrders() yang memastikan pembatalan tersimpan.
  if(($o['status']??'')==='pending'&&($o['paymentState']??'')==='pending'&&isset($o['createdAt'])&&(time()-strtotime($o['createdAt']))>self::PAYMENT_DEADLINE_MINUTES*60){$this->restoreStock($o);$o['status']='cancelled';$o['cancelReason']='expired';self::pushHistory($o,'cancelled');$this->put('zeta-orders-v2',$o['id'],$o);$this->notify([$o['customerId']],'order','Pesanan '.$o['code'].' dibatalkan otomatis','Batas waktu bayar '.self::PAYMENT_DEADLINE_MINUTES.' menit habis; stok dikembalikan.',$o['id']);self::require(false,'Pesanan dibatalkan otomatis: batas waktu bayar '.self::PAYMENT_DEADLINE_MINUTES.' menit sudah habis.',422);}
  // Immutable transaction snapshots; browser cannot rewrite prices, owner or items.
  foreach(['customerId','storeIds','type','foodDetails','marketDetails','pickupCoordinates','destinationCoordinates','distanceKm','packageDetails','checkout','tip','subtotal'] as $f)self::require(($n[$f]??null)==($o[$f]??null),'Detail transaksi tidak boleh ditulis ulang.',422);
  // Field yang dihitung server (grup pecah toko, dasar cashback) dipulihkan dari data lama; browser tidak boleh menulisnya.
  foreach(['groupId','groupIndex','groupCount','cashbackBase','payoutMerchantCredited','payoutMerchantAmount','payoutDriverCredited','payoutDriverAmount','payoutMerchantReversed','payoutDriverReversed'] as $f){if(array_key_exists($f,$o))$n[$f]=$o[$f];else unset($n[$f]);}
  if(($n['paymentState']??'pending')!==$o['paymentState']){
   // HIGH-3: paymentState hanya boleh berubah lewat payOrder() (/api/pay).
   // Patch mentah dari browser yang mengubahnya ditolak di sini.
   self::require($viaPay,'Status pembayaran hanya dapat diubah lewat layar pembayaran.',422);
   self::require($admin||$o['customerId']===$a['id']);self::require($o['status']!=='cancelled'&&$o['paymentState']==='pending','Pembayaran sudah selesai atau order dibatalkan.',409);
   self::require(in_array($n['paymentMethod']??'',['qris','transfer','cod','zetapay']),'Metode tidak valid.',422);
   $discount=0;$vid=$n['voucherId']??'';
   // v2.6.24 voucher toko: satu pesanan = satu diskon. Bila order sudah
   // mendapat diskon kode platform saat dibuat (discount > 0, atau kode
   // ZETAPROMO/DISKON50/GRATISONGKIR di promoCode / checkout.promoCode —
   // market mencatat promo di checkout, bukan di discount), voucher toko
   // diabaikan: diskon 0, voucher TIDAK ditandai terpakai, dan voucherId
   // dihapus dari order. Klien menegakkan saling lepas; ini pengaman
   // bila klien lama/dimodifikasi mengirim keduanya.
   $promoCodes=['ZETAPROMO','DISKON50','GRATISONGKIR'];
   $hasPromo=((int)($o['discount']??0))>0||in_array(strtoupper(trim((string)($o['promoCode']??''))),$promoCodes,true)||in_array(strtoupper(trim((string)($o['checkout']['promoCode']??''))),$promoCodes,true);
   if($vid&&$hasPromo){$vid='';$n['voucherId']=null;}
   if($vid){$v=$this->get('zeta-vouchers-v2',$vid);self::require($v&&empty($v['disabled'])&&in_array($o['customerId'],$v['savedBy']??[],true)&&!in_array($o['customerId'],$v['usedBy']??[],true)&&strtotime($v['expires'].' 23:59:59')>=time()&&$o['fare']>=$v['minimum']&&(self::voucherStoreId($v)===''||$o['storeIds']===[self::voucherStoreId($v)]),'Voucher tidak berlaku.',422);$discount=min($o['fare'],$v['amount']);$v['usedBy'][]=$o['customerId'];$this->put('zeta-vouchers-v2',$vid,$v);}
   // shortcut: pembayaran simulasi, status jadi paid tanpa gateway; upgrade saat ada Midtrans/Xendit.
   $n['discount']=$discount;$n['fare']=$o['fare']-$discount;$n['paymentState']=$n['paymentMethod']==='cod'?'cod':'paid';
   if(($n['paymentMethod']??'')==='zetapay'){
    $buyerRow=$this->user($o['customerId']);self::require($buyerRow!==null,'Pembeli tidak ditemukan.',422);
    $bp=json_decode($buyerRow['profile'],true);self::require((int)($bp['zetaPayBalance']??0)>=(int)$n['fare'],'Saldo ZetaPay tidak mencukupi untuk pembayaran ini.',422);
    $bp['zetaPayBalance']-=(int)$n['fare'];$this->saveUser($bp);
    // Riwayat dompet hanya mencatat uang yang benar-benar keluar dari dompet (zetapay); qris/transfer tidak menyentuh saldo.
    $this->walletTx($o['customerId'],'payment',-((int)$n['fare']),$o['id'],'Pembayaran '.$o['code'].'');
   }
   // v2.6.17 payout: merchant dikredit saat bayar terkonfirmasi (paid saja,
   // bukan COD — COD tidak ada uang masuk ke sistem; merchant COD dibayar
   // jaring pengaman di blok completed). Sekali saja (guard flag).
   // FIX 11: kredit saat bayar memakai reservasi ongkir minimum (driver
   // belum ditugaskan saat ini) supaya merchant tidak kelebihan bayar
   // saat driver dikredit di waktu selesai; bila pesanan selesai tanpa
   // driver, reservasi dikembalikan di applyCompletionEffects().
   if(($n['paymentState']??'')==='paid'&&empty($o['payoutMerchantCredited']))$this->creditMerchantPayout($n,true);
  }else {self::require(($n['fare']??null)===$o['fare']&&($n['discount']??0)===($o['discount']??0)&&($n['voucherId']??null)===($o['voucherId']??null),'Nominal hanya dapat diubah lewat pembayaran.',422);}
  if(($n['review']??null)!=($o['review']??null)){
   $oldR=$o['review']??null;$newR=$n['review'];self::require(is_array($newR),'Ulasan tidak valid.',422);
   if(($newR['rating']??null)!==($oldR['rating']??null)||($newR['comment']??null)!==($oldR['comment']??null)){
    self::require(($admin||$o['customerId']===$a['id'])&&$o['status']==='completed','Ulasan hanya untuk order selesai.',422);
    self::require(is_int($newR['rating']??null)&&$newR['rating']>=1&&$newR['rating']<=5,'Rating harus 1 sampai 5.',422);
    self::require(is_string($newR['comment']??'')&&mb_strlen($newR['comment']??'')<=2000,'Komentar ulasan tidak valid.',422);
   }
   // FIX 8 (8 Des 2026): stempel pengiriman ulasan pertama — server yang
   // menentukan, klien tidak bisa memalsukan. Akar hantu bintang-5: form
   // ulasan selalu membawa rating default 5, jadi sekali "Simpan ulasan"
   // terklik (termasuk Enter di kolom komentar) ulasan {rating:5} langsung
   // tersinkron ke server tanpa tanda pernah dikirim. Mulai sekarang
   // ulasan hanya dirender bila punya submittedAt; ulasan lama tanpa
   // stempel dianggap belum terkirim dan tidak tampil. Edit ulasan yang
   // sudah terkirim mempertahankan stempel aslinya.
   if($oldR===null){if(isset($newR['rating'])){$newR['submittedAt']=gmdate('c');$newR['submittedBy']=$a['id'];}}
   else{$newR['submittedAt']=$oldR['submittedAt']??null;$newR['submittedBy']=$oldR['submittedBy']??null;}
   if(($newR['reply']??null)!==($oldR['reply']??null)){
    self::require($oldR!==null,'Balasan hanya untuk ulasan yang sudah ada.',422);
    self::require($admin||in_array($a['storeId']??'', $o['storeIds']??[],true),'Balasan ulasan hanya oleh penjual toko.',403);
    $rt=trim($newR['reply']['text']??'');self::require(mb_strlen($rt)>=1&&mb_strlen($rt)<=500,'Balasan ulasan 1-500 karakter.',422);
    $newR['reply']=['text'=>$rt,'by'=>$a['name'],'at'=>gmdate('c')];$n['review']=$newR;
   }
   // FIX2 BUG-4: flag hidden (sembunyikan ulasan) — HANYA admin yang
   // boleh mengubahnya; merchant/pembeli tidak bisa menyembunyikan
   // ulasan sendiri. Moderasi hanya menyembunyikan, data tetap ada
   // dan bisa ditampilkan lagi (hidden=false). Dinormalisasi ke bool.
   if(($newR['hidden']??false)!==($oldR['hidden']??false)){
    self::require($admin,'Hanya admin yang dapat menyembunyikan ulasan.',403);
   }
   $newR['hidden']=!empty($newR['hidden']);$n['review']=$newR;
   if(isset($newR['productId'])&&$newR['productId']!==($oldR['productId']??null)){
    $ids=[];foreach(array_merge($o['marketDetails']['items']??[],$o['foodDetails']['items']??[]) as $it){$ids[]=$it['productId']??'';foreach($it['bundleItems']??[] as $bi)$ids[]=$bi['productId']??'';}
    self::require(in_array($newR['productId'],$ids,true),'Produk ulasan tidak ada di pesanan ini.',422);
   }
   if(isset($newR['driverId']))self::require($newR['driverId']===($o['driverId']??null),'Driver ulasan tidak sesuai pesanan.',422);
   if(isset($newR['restaurantId']))self::require(in_array($newR['restaurantId'],$o['storeIds']??[],true),'Restoran ulasan tidak sesuai pesanan.',422);
  }
  if(($n['driverId']??'')!==($o['driverId']??''))self::require($admin||$a['role']==='driver'&&empty($o['driverId'])&&$n['driverId']===$a['id']&&$o['paymentState']!=='pending');
  if($n['status']!==$o['status']){
   self::require(in_array($n['status'],['pending','kitchen_preparing','food_ready','seller_confirmed','packed','driver_assigned','driver_arrived','in_transit','completed','cancelled']),'Status tidak valid.',422);
   self::require($admin||!in_array($o['status'],['completed','cancelled']),'Pesanan sudah final.',422);
   // Tabel transisi berlaku untuk semua peran termasuk admin.
   self::require(in_array($n['status'],self::TRANSITIONS[$o['type']??''][$o['status']]??[],true),'Transisi status tidak valid: '.($o['status']??'').' tidak bisa menjadi '.$n['status'].'.',422);
   self::require($n['status']==='cancelled'||$o['paymentState']!=='pending','Pembayaran belum selesai.',422);
   if(!$admin){$allowed=$a['role']==='merchant'?['kitchen_preparing','food_ready','seller_confirmed','packed','cancelled']:($a['role']==='driver'?['driver_assigned','driver_arrived','in_transit','completed','cancelled']:['completed','cancelled']);self::require(in_array($n['status'],$allowed),'Status bukan kewenangan peran ini.');if($a['role']==='driver')self::require(($n['driverId']??'')===$a['id']);}
   if($n['status']==='cancelled')$this->cancelOrder($o,($n['paymentState']??$o['paymentState'])==='paid',(int)($n['fare']??$o['fare']),$n);
  }
  // A1: status yang diminta client dicatat sebelum auto-assign (di bawah) menimpa $n['status'].
  $requestedStatus=$n['status'];
  // Simulasi dispatch: pesanan berbayar yang siap diantar dan belum punya
  // driver langsung ditugaskan ke mitra simulasi, agar alur tidak berhenti
  // di 'pending' menunggu driver manusia masuk (akar penyebab resi
  // ZTA-SEND2611081667 macet: tombol "Terima pesanan" pembeli tidak
  // mengubah status apa pun dan tidak ada yang menugaskan driver). Hanya
  // untuk transisi yang sah menurut TRANSITIONS; pesanan yang drivernya
  // sudah diambil manusia tidak disentuh. Event "Pembaruan ..." dan
  // notifikasi ditambahkan blok di bawah seperti perubahan status biasa.
  if(empty($n['driverId'])&&in_array($n['paymentState']??$o['paymentState']??'pending',['paid','cod'],true)){
   $ready=(in_array($n['type']??'', ['ride','car','send'],true)&&($n['status']??'')==='pending')
    ||(($n['type']??'')==='food'&&($n['status']??'')==='food_ready')
    ||(($n['type']??'')==='market'&&($n['status']??'')==='packed');
   if($ready&&in_array('driver_assigned',self::TRANSITIONS[$n['type']??''][$n['status']]??[],true))$this->autoAssignDriver($n);
  }
  self::require(is_array($n['decisions']??[]),'Keputusan pesanan tidak valid.',422);
  foreach($n['decisions']??[] as $uid=>$value)if(($o['decisions'][$uid]??null)!==$value)self::require(($admin||$uid===$a['id'])&&in_array($value,['accepted','rejected']));
  // Escrow demo dihitung server, bukan dari browser: dibayar -> ditahan; selesai -> diteruskan (semua tipe); batal setelah bayar -> refunded; COD tidak pernah ditahan ('none').
  // HIGH-3: perubahan escrowState lewat patch ditolak; nilainya selalu
  // dihitung ulang dari $o di bawah (dan lewat payOrder() juga).
  if(!$viaPay)self::require(($n['escrowState']??$o['escrowState']??'none')===($o['escrowState']??'none'),'Status escrow dihitung server dan tidak dapat diubah dari browser.',422);
  $escrow=$o['escrowState']??'none';
  if(($n['paymentState']??'pending')==='paid'&&$escrow==='none')$escrow='held';
  if(($n['status']??'')==='cancelled'&&($n['paymentState']??$o['paymentState'])==='paid')$escrow='refunded';
  if(($n['status']??'')==='completed'&&$escrow==='held')$escrow='released';
  $n['escrowState']=$escrow;
  // v2.6 cashback + v2.6.17 payout saat completed (paid/cod), sekali saja —
  // lihat applyCompletionEffects() (dipakai juga sapuan dispatch untuk
  // pesanan simulasi yang diselesaikan otomatis setelah timeout).
  $this->applyCompletionEffects($n,$o);
  // A1 (Fase 4): statusHistory dihitung server — nilai kiriman client diabaikan.
  $n['statusHistory']=$o['statusHistory']??[];
  if(($requestedStatus??$n['status'])!==($o['status']??''))self::pushHistory($n,$requestedStatus??$n['status']);
  if(($n['status']??'')!==($requestedStatus??$n['status']))self::pushHistory($n,$n['status']);
  // A2: alasan penolakan hanya bisa diisi saat membatalkan; di luar itu dipertahankan.
  if(($n['status']??'')==='cancelled'&&($o['status']??'')!=='cancelled'){
   $reason=trim((string)($n['rejectReason']??''));self::require(mb_strlen($reason)<=500,'Alasan penolakan maksimal 500 karakter.',422);$n['rejectReason']=$reason;
   if(in_array($a['role']??'', ['merchant','driver'], true))$n['rejectedBy']=$a['id'];
  }else{$n['rejectReason']=$o['rejectReason']??'';if(array_key_exists('rejectedBy',(array)$o))$n['rejectedBy']=$o['rejectedBy'];else unset($n['rejectedBy']);}
  // A15: foto bukti antar hanya oleh driver pesanan ini (atau admin), saat in_transit/completed.
  if(($n['deliveryProofPhoto']??null)!==($o['deliveryProofPhoto']??null)){
   self::require($admin||($a['role']==='driver'&&($o['driverId']??'')===$a['id']),'Foto bukti antar hanya oleh driver pesanan ini.',403);
   self::require(in_array($n['status']??'', ['in_transit','completed'], true),'Foto bukti antar hanya saat pesanan diantar/selesai.',422);
   $this->image($n['deliveryProofPhoto']);
  }
  $n['events']=$o['events']??[];$n['events'][]=['at'=>gmdate('c'),'actor'=>$a['name'],'action'=>'Pembaruan '.$n['status'].' / '.$n['paymentState']];
  if(($n['status']??'')!==($o['status']??'')){
   $label=['pending'=>'menunggu konfirmasi','kitchen_preparing'=>'sedang disiapkan toko','food_ready'=>'siap diambil','seller_confirmed'=>'penjual mengonfirmasi pesanan','packed'=>'pesanan dikemas','driver_assigned'=>'driver menerima pesanan','driver_arrived'=>'driver tiba','in_transit'=>'dalam perjalanan','completed'=>'selesai','cancelled'=>'dibatalkan'][$n['status']]??$n['status'];
   if(($a['id']??'')===($o['customerId']??''))$this->notify($this->storeOwners($o),'order','Pesanan '.$o['code'].' '.$label,'Status pesanan berubah menjadi '.$label.'.',$o['id']);
   else{$this->notify([$o['customerId']],'order','Pesanan '.$o['code'].' '.$label,'Status pesanan Anda berubah menjadi '.$label.'.',$o['id']);
    // v2.6.20 notifikasi: (a) admin mengubah status -> toko juga diberitahu;
    // (b) pesanan siap diambil & driver sudah ditugaskan sejak lama (bukan
    // baru ditugaskan di panggilan ini — itu sudah dinotifikasi di bawah) ->
    // driver diberitahu supaya segera mengambil.
    if($admin)$this->notify($this->storeOwners($o),'order','Pesanan '.$o['code'].' '.$label,'Admin mengubah status pesanan menjadi '.$label.'.',$o['id']);
    if(in_array($n['status'],['food_ready','packed'],true)&&!empty($n['driverId']??'')&&($n['driverId']??'')===($o['driverId']??''))$this->notify([$n['driverId']],'order','Pesanan '.$o['code'].' siap diambil','Pesanan '.$o['code'].' sudah siap; silakan ambil di toko.',$o['id']);}
  }
  if(($n['driverId']??'')!==($o['driverId']??'')&&!empty($n['driverId']))$this->notify([$n['driverId']],'order','Pesanan baru untuk Anda','Pesanan '.$o['code'].' ditugaskan kepada Anda.',$o['id']);
  return $n;
 }
}
