<?php
// Uji domain mandiri tanpa menyentuh database aplikasi.
define('APPPATH',dirname(__DIR__).'/app/');define('WRITEPATH',dirname(__DIR__).'/writable/');
require APPPATH.'Models/ZetaStore.php';
use App\Models\ZetaStore;
$s=new ZetaStore(':memory:');$s->install();$users=$s->users();$buyer=$users[0];$merchant=$users[1];$driver=$users[2];$admin=$users[3];$count=0;
function check($yes,$name){global $count;if(!$yes)throw new RuntimeException('GAGAL: '.$name);echo 'LULUS: '.$name.PHP_EOL;$count++;}
function rejects(callable $f,$name){try{$f();}catch(RuntimeException $e){check(true,$name);return;}check(false,$name);}
function change($k,$id,$before,$after){return ['key'=>$k,'id'=>$id,'before'=>$before,'after'=>$after];}
check(password_verify('CHANGE_ME_DEMO_PASSWORD',$s->user($buyer['id'])['password_hash']),'password tersimpan dalam hash');
check(!str_contains(json_encode($s->snapshot($buyer)),'password'),'respons tidak membocorkan password');
$own=$s->get('zeta-food-v2','food-1');$foreign=array_values(array_filter($s->all('zeta-food-v2'),fn($p)=>$p['restaurantId']!==$merchant['storeId']))[0];
check(count($s->snapshot($merchant)['data']['zeta-food-v2'])===5,'katalog penjual hanya Store ID sendiri'); // v2.6.6: resto-1 kini 5 item (food-1,2,6,7,11), dulu 2
rejects(fn()=>$s->patch($merchant,[change('zeta-food-v2',$foreign['id'],$foreign,[...$foreign,'price'=>100])]),'penjual ditolak mengedit toko lain');
$s->patch($admin,[change('zeta-food-v2',$foreign['id'],$foreign,[...$foreign,'price'=>25000])]);check($s->get('zeta-food-v2',$foreign['id'])['price']===25000,'admin dapat mengedit toko lain');
rejects(fn()=>$s->patch($buyer,[change('zeta-food-v2',$own['id'],$own,[...$own,'price'=>1])]),'pembeli tidak bisa mengubah harga');
$order=['id'=>'test-food','code'=>'TEST','type'=>'food','title'=>'Uji makanan','customerId'=>$buyer['id'],'storeIds'=>['resto-1'],'foodDetails'=>['restaurantName'=>'Dapur Zeta','items'=>[['name'=>$own['name'],'quantity'=>1,'price'=>1]]],'destinationCoordinates'=>['lat'=>-6.2,'lng'=>106.84],'pickupCoordinates'=>['lat'=>-6.2,'lng'=>106.84],'fare'=>1,'status'=>'completed','paymentState'=>'paid','paymentMethod'=>'qris'];
$s->patch($buyer,[change('zeta-orders-v2',$order['id'],null,$order)]);$o=$s->get('zeta-orders-v2',$order['id']);
check($o['fare']===40000.0||$o['fare']===40000,'server menghitung harga dan ongkir ulang');check($o['status']==='pending'&&$o['paymentState']==='pending','browser tidak dapat membuat order langsung lunas');check($s->get('zeta-food-v2','food-1')['stock']===$own['stock']-1,'stok dikurangi atomik');
$far=[...$order,'id'=>'far','destinationCoordinates'=>['lat'=>-6.91,'lng'=>107.61]];
rejects(fn()=>$s->patch($buyer,[change('zeta-orders-v2','far',null,$far)]),'makanan melebihi 30 km ditolak server');check($s->get('zeta-food-v2','food-1')['stock']===$own['stock']-1,'stok rollback setelah order ditolak');
$v=['id'=>'voucher-test','code'=>'UJI','amount'=>5000,'minimum'=>1000,'expires'=>'2099-12-31','savedBy'=>[],'usedBy'=>[]];$s->patch($admin,[change('zeta-vouchers-v2',$v['id'],null,$v)]);$s->patch($buyer,[change('zeta-vouchers-v2',$v['id'],$v,[...$v,'savedBy'=>[$buyer['id']]])]);
$paid=[...$o,'paymentState'=>'paid','voucherId'=>$v['id'],'fare'=>1];$s->patch($buyer,[change('zeta-orders-v2',$o['id'],$o,$paid)]);$paid=$s->get('zeta-orders-v2',$o['id']);check($paid['fare']==35000&&$paid['discount']==5000,'diskon dihitung server satu kali');
rejects(fn()=>$s->patch($buyer,[change('zeta-orders-v2',$o['id'],$o,$paid)]),'pembayaran stale ditolak tanpa diskon ganda');
check(count($s->get('zeta-vouchers-v2',$v['id'])['usedBy'])===1,'voucher hanya satu penggunaan');
$assigned=[...$paid,'driverId'=>$driver['id'],'driverName'=>$driver['name'],'status'=>'driver_assigned'];$s->patch($driver,[change('zeta-orders-v2',$paid['id'],$paid,$assigned)]);check($s->get('zeta-orders-v2',$paid['id'])['driverId']===$driver['id'],'driver menerima penugasan');
$thread=['id'=>'chat-test','members'=>[$buyer['id'],$merchant['id']],'messages'=>[['id'=>'m1','sender'=>$buyer['id'],'text'=>'Halo toko','at'=>gmdate('c')]]];$s->patch($buyer,[change('zeta-conversations-v2',$thread['id'],null,$thread)]);
check(count($s->snapshot($merchant)['data']['zeta-conversations-v2'])===1&&count($s->snapshot($driver)['data']['zeta-conversations-v2'])===0,'chat hanya anggota dan admin');
rejects(fn()=>$s->patch($driver,[change('zeta-conversations-v2',$thread['id'],$thread,[...$thread,'messages'=>[]])]),'driver lain tidak dapat mengubah chat');
$reply=[...$thread,'messages'=>[...$thread['messages'],['id'=>'m2','sender'=>$admin['id'],'text'=>'Admin membantu','at'=>gmdate('c')]]];$s->patch($admin,[change('zeta-conversations-v2',$thread['id'],$thread,$reply)]);check(count($s->get('zeta-conversations-v2','chat-test')['messages'])===2,'admin bisa membalas semua chat');
rejects(fn()=>$s->patch($buyer,[change('zeta-carts-v2',$merchant['id'],null,[])]),'keranjang akun lain tidak dapat diubah');
$s->patch($buyer,[change('zeta-delivery-locations-v1',$buyer['id'],null,['lat'=>-6.2,'lng'=>106.8])]);$s->patch($buyer,[change('zeta-delivery-locations-v1',$buyer['id'],['lat'=>-6.2,'lng'=>106.8],null)]);check($s->get('zeta-delivery-locations-v1',$buyer['id'])===null,'lokasi tersimpan dapat dihapus');
$invalid=[...$o,'review'=>['rating'=>6,'comment'=>'Uji']];$current=$s->get('zeta-orders-v2',$o['id']);rejects(fn()=>$s->patch($buyer,[change('zeta-orders-v2',$o['id'],$current,[...$current,'review'=>['rating'=>6]])]),'rating tidak valid atau order belum selesai ditolak');
check((int)$s->db->query('SELECT COUNT(*) FROM audit_events')->fetchColumn()>0,'aksi tersimpan di audit server');
function rejects422(callable $f,$name){try{$f();}catch(RuntimeException $e){check($e->getCode()===422,$name.' (422, bukan 500)');return;}check(false,$name);}
$badOrder=['id'=>'bad-items','type'=>'food','foodDetails'=>['items'=>'bukan-array'],'storeIds'=>['resto-1'],'destinationCoordinates'=>['lat'=>-6.2,'lng'=>106.84],'pickupCoordinates'=>['lat'=>-6.2,'lng'=>106.84]];
rejects422(fn()=>$s->patch($buyer,[change('zeta-orders-v2','bad-items',null,$badOrder)]),'item keranjang berbentuk string ditolak 422');
$cur=$s->get('zeta-orders-v2','test-food');
rejects422(fn()=>$s->patch($buyer,[change('zeta-orders-v2','test-food',$cur,[...$cur,'decisions'=>'ya'])]),'keputusan pesanan berbentuk string ditolak 422');
rejects422(fn()=>$s->patch($buyer,[change('zeta-conversations-v2','bad-chat',null,['id'=>'bad-chat','members'=>'bukan-array','messages'=>[]])]),'anggota percakapan berbentuk string ditolak 422');
// --- v2.2: wishlist, notifikasi, retur/refund, escrow, balasan ulasan ---
$seller1=array_values(array_filter($users,fn($u)=>($u['storeId']??'')==='seller-1'))[0];
$sellerTech=array_values(array_filter($users,fn($u)=>($u['storeId']??'')==='seller-tech'))[0];
rejects422(fn()=>$s->patch($buyer,[change('zeta-wishlist-v1',$buyer['id'],null,['tidak-ada'])]),'wishlist produk tidak ada ditolak 422');
$s->patch($buyer,[change('zeta-wishlist-v1',$buyer['id'],null,['prod-1','prod-2'])]);check($s->get('zeta-wishlist-v1',$buyer['id'])===['prod-1','prod-2'],'wishlist tersimpan di server');
rejects(fn()=>$s->patch($buyer,[change('zeta-wishlist-v1',$seller1['id'],null,['prod-1'])]),'wishlist akun lain tidak dapat diubah');
rejects(fn()=>$s->patch($buyer,[change('zeta-notifications-v2','n1',null,['id'=>'n1','userId'=>$buyer['id'],'type'=>'order','title'=>'x','body'=>'y','read'=>false])]),'notifikasi tidak bisa dibuat browser');
$prod=$s->get('zeta-products-v2','prod-1');
$morder=['id'=>'test-market','code'=>'MKT-TEST','type'=>'market','title'=>'Uji market','customerId'=>$buyer['id'],'storeIds'=>['seller-1'],'marketDetails'=>['sellerName'=>'Kopi Nusantara Official Store','items'=>[['productId'=>'prod-1','name'=>$prod['name'],'quantity'=>1,'price'=>1]]],'pickupCoordinates'=>['lat'=>-6.2,'lng'=>106.84],'destinationCoordinates'=>['lat'=>-6.2,'lng'=>106.84],'fare'=>1,'status'=>'pending','paymentState'=>'pending','paymentMethod'=>'qris'];
$s->patch($buyer,[change('zeta-orders-v2',$morder['id'],null,$morder)]);$mo=$s->get('zeta-orders-v2',$morder['id']);
check(($mo['escrowState']??'')==='none','escrow order baru none');
check($mo['marketDetails']['items'][0]['price']===$prod['price'],'harga market dari katalog server');
$paidM=[...$mo,'paymentState'=>'paid','paymentMethod'=>'qris'];$s->patch($buyer,[change('zeta-orders-v2',$mo['id'],$mo,$paidM)]);$mo=$s->get('zeta-orders-v2',$mo['id']);
check($mo['escrowState']==='held','escrow ditahan setelah bayar (demo)');
check(count(array_filter($s->all('zeta-wallet-tx-v2'),fn($t)=>$t['kind']==='payment'&&($t['orderId']??'')==='test-market'))===0,'pembayaran QRIS tidak mencatat walletTx payment (bukan uang dompet)');
check(array_values(array_filter($s->users(),fn($u)=>$u['id']===$buyer['id']))[0]['zetaPayBalance']===350000,'pembayaran QRIS tidak mengubah saldo ZetaPay');
// Rantai legal market: penjual konfirmasi -> kemas -> driver -> tiba -> antar -> pembeli konfirmasi terima (pending->completed langsung kini ditolak, lihat tes di bawah).
// v2.6.6 dispatch: saat penjual mengemas, driver simulasi langsung ditugaskan (status packed tidak lagi menetap);
// langkah driver_arrived/in_transit dimajukan admin karena driverId kini milik mitra simulasi, bukan akun driver demo.
$sc=[...$mo,'status'=>'seller_confirmed'];$s->patch($seller1,[change('zeta-orders-v2',$mo['id'],$mo,$sc)]);$mo=$s->get('zeta-orders-v2',$mo['id']);
check($mo['status']==='seller_confirmed','penjual market bisa konfirmasi pesanan');
$pk=[...$mo,'status'=>'packed'];$s->patch($seller1,[change('zeta-orders-v2',$mo['id'],$mo,$pk)]);$mo=$s->get('zeta-orders-v2',$mo['id']);
check($mo['status']==='driver_assigned'&&($mo['driverAutoAssigned']??false)===true&&!empty($mo['driverId']),'penjual mengemas lalu driver simulasi langsung ditugaskan (v2.6.6 dispatch)');
$ar=[...$mo,'status'=>'driver_arrived'];$s->patch($admin,[change('zeta-orders-v2',$mo['id'],$mo,$ar)]);$mo=$s->get('zeta-orders-v2',$mo['id']);
check($mo['status']==='driver_arrived','driver tiba di lokasi penjual');
$it=[...$mo,'status'=>'in_transit'];$s->patch($admin,[change('zeta-orders-v2',$mo['id'],$mo,$it)]);$mo=$s->get('zeta-orders-v2',$mo['id']);
check($mo['status']==='in_transit','driver mengantar pesanan');
$done=[...$mo,'status'=>'completed'];$s->patch($buyer,[change('zeta-orders-v2',$mo['id'],$mo,$done)]);$mo=$s->get('zeta-orders-v2',$mo['id']);
check($mo['escrowState']==='released','escrow diteruskan saat pembeli konfirmasi terima (demo)');
check(count(array_filter($s->all('zeta-notifications-v2'),fn($n)=>$n['userId']===$seller1['id']&&$n['type']==='order'))===1,'perubahan status pesanan memberi notifikasi ke penjual');
$rev=[...$mo,'review'=>['rating'=>5,'comment'=>'Bagus','productId'=>'prod-1']];$s->patch($buyer,[change('zeta-orders-v2',$mo['id'],$mo,$rev)]);$mo=$s->get('zeta-orders-v2',$mo['id']);
check($mo['review']['rating']===5,'ulasan tersimpan di order');
rejects(fn()=>$s->patch($sellerTech,[change('zeta-orders-v2',$mo['id'],$mo,[...$mo,'review'=>[...$mo['review'],'reply'=>['text'=>'Terima kasih']]])]),'balasan ulasan oleh toko lain ditolak');
$rep=[...$mo,'review'=>[...$mo['review'],'reply'=>['text'=>'Terima kasih']]];$s->patch($seller1,[change('zeta-orders-v2',$mo['id'],$mo,$rep)]);$mo=$s->get('zeta-orders-v2',$mo['id']);
check(($mo['review']['reply']['text']??'')==='Terima kasih'&&($mo['review']['reply']['by']??'')===$seller1['name'],'penjual toko bisa membalas ulasan');
$ret=['id'=>'ret-1','orderId'=>'test-market','reason'=>'Barang rusak/cacat','description'=>'Kemasan rusak','status'=>'open'];
rejects(fn()=>$s->patch($seller1,[change('zeta-returns-v2','ret-1',null,$ret)]),'retur oleh bukan pemilik ditolak');
$s->patch($buyer,[change('zeta-returns-v2','ret-1',null,$ret)]);$rc=$s->get('zeta-returns-v2','ret-1');
check($rc['buyerId']===$buyer['id']&&$rc['refundAmount']===$mo['fare']&&$rc['sellerId']==='seller-1','retur dibuat dengan refund sebesar fare');
rejects(fn()=>$s->patch($buyer,[change('zeta-returns-v2','ret-2',null,['id'=>'ret-2','orderId'=>'test-market','reason'=>'Berubah pikiran','description'=>'Batal','status'=>'open'])]),'satu retur terbuka per order');
$balBefore=array_values(array_filter($s->users(),fn($u)=>$u['id']===$buyer['id']))[0]['zetaPayBalance'];
$dec=[...$rc,'status'=>'approved','decisionNote'=>'Disetujui, refund diproses'];
rejects(fn()=>$s->patch($sellerTech,[change('zeta-returns-v2','ret-1',$rc,$dec)]),'keputusan retur oleh toko lain ditolak');
$s->patch($seller1,[change('zeta-returns-v2','ret-1',$rc,$dec)]);$rc=$s->get('zeta-returns-v2','ret-1');
check($rc['status']==='approved','retur disetujui penjual');
$balAfter=array_values(array_filter($s->users(),fn($u)=>$u['id']===$buyer['id']))[0]['zetaPayBalance'];
check($balAfter===$balBefore+$rc['refundAmount'],'refund simulasi masuk saldo pembeli');
check($s->get('zeta-orders-v2','test-market')['escrowState']==='refunded','escrow menjadi refunded setelah retur disetujui');
check(count(array_filter($s->all('zeta-wallet-tx-v2'),fn($t)=>$t['kind']==='refund'&&($t['orderId']??'')==='test-market'))===1,'refund tercatat di riwayat dompet');
check(count(array_filter($s->all('zeta-notifications-v2'),fn($n)=>$n['userId']===$buyer['id']&&$n['type']==='return'))===1,'keputusan retur memberi notifikasi ke pembeli');
$notif=array_values(array_filter($s->all('zeta-notifications-v2'),fn($n)=>$n['userId']===$buyer['id']))[0];
rejects(fn()=>$s->patch($seller1,[change('zeta-notifications-v2',$notif['id'],$notif,[...$notif,'read'=>true])]),'notifikasi orang lain tidak bisa ditandai dibaca');
rejects(fn()=>$s->patch($buyer,[change('zeta-notifications-v2',$notif['id'],$notif,[...$notif,'title'=>'diubah','read'=>true])]),'isi notifikasi tidak bisa diubah');
$s->patch($buyer,[change('zeta-notifications-v2',$notif['id'],$notif,[...$notif,'read'=>true])]);check($s->get('zeta-notifications-v2',$notif['id'])['read']===true,'pemilik bisa menandai notifikasi dibaca');
rejects(fn()=>$s->patch($buyer,[change('zeta-wallet-tx-v2','w1',null,['id'=>'w1','userId'=>$buyer['id'],'kind'=>'topup','amount'=>999,'note'=>'palsu'])]),'riwayat dompet tidak bisa ditulis browser');
$thread2=['id'=>'chat-test-2','members'=>[$buyer['id'],$seller1['id']],'messages'=>[['id'=>'m1','sender'=>$buyer['id'],'text'=>'Halo','at'=>gmdate('c')]]];$s->patch($buyer,[change('zeta-conversations-v2',$thread2['id'],null,$thread2)]);
check(count(array_filter($s->all('zeta-notifications-v2'),fn($n)=>$n['userId']===$seller1['id']&&$n['type']==='chat'))===1,'pesan chat baru memberi notifikasi ke lawan bicara');
// --- Perbaikan audit alur bisnis (Phase 1 backend): ZetaPay, refund batal, transisi, GRATISONGKIR, deadline, escrow, retur COD ---
$bal=fn($id)=>array_values(array_filter($s->users(),fn($u)=>$u['id']===$id))[0]['zetaPayBalance'];
$seller3=array_values(array_filter($users,fn($u)=>($u['storeId']??'')==='seller-3'))[0];
$mkMarket=function(string $id,string $prodId,int $qty,array $checkout=[])use($s,$buyer){$prod=$s->get('zeta-products-v2',$prodId);$o=['id'=>$id,'code'=>$id,'type'=>'market','title'=>'Uji','customerId'=>$buyer['id'],'storeIds'=>[$prod['sellerId']],'marketDetails'=>['sellerName'=>$prod['sellerName'],'items'=>[['productId'=>$prodId,'name'=>$prod['name'],'quantity'=>$qty,'price'=>1]]],'pickupCoordinates'=>['lat'=>-6.2,'lng'=>106.84],'destinationCoordinates'=>['lat'=>-6.2,'lng'=>106.84],'fare'=>1,'status'=>'pending','paymentState'=>'pending','paymentMethod'=>'qris'];if($checkout)$o['checkout']=$checkout;$s->patch($buyer,[change('zeta-orders-v2',$id,null,$o)]);return $s->get('zeta-orders-v2',$id);};
$pay=function(array $o,string $method)use($s,$buyer){$n=[...$o,'paymentState'=>$method==='cod'?'cod':'paid','paymentMethod'=>$method];$s->patch($buyer,[change('zeta-orders-v2',$o['id'],$o,$n)]);return $s->get('zeta-orders-v2',$o['id']);};
$cancel=function(array $o,array $actor)use($s){$n=[...$o,'status'=>'cancelled'];$s->patch($actor,[change('zeta-orders-v2',$o['id'],$o,$n)]);return $s->get('zeta-orders-v2',$o['id']);};
$completeMarket=function(array $o)use($s,$seller1,$admin,$buyer){$sc=[...$o,'status'=>'seller_confirmed'];$s->patch($seller1,[change('zeta-orders-v2',$o['id'],$o,$sc)]);$o=$s->get('zeta-orders-v2',$o['id']);$pk=[...$o,'status'=>'packed'];$s->patch($seller1,[change('zeta-orders-v2',$o['id'],$o,$pk)]);$o=$s->get('zeta-orders-v2',$o['id']);/* v2.6.6: packed langsung menugaskan driver simulasi (driver_assigned), jadi lanjutkan sebagai admin. */$ar=[...$o,'status'=>'driver_arrived'];$s->patch($admin,[change('zeta-orders-v2',$o['id'],$o,$ar)]);$o=$s->get('zeta-orders-v2',$o['id']);$it=[...$o,'status'=>'in_transit'];$s->patch($admin,[change('zeta-orders-v2',$o['id'],$o,$it)]);$o=$s->get('zeta-orders-v2',$o['id']);$dn=[...$o,'status'=>'completed'];$s->patch($buyer,[change('zeta-orders-v2',$o['id'],$o,$dn)]);return $s->get('zeta-orders-v2',$o['id']);};
// ZetaPay saldo kurang -> 422, saldo utuh, tetap pending, tanpa walletTx.
$stockBefore=$s->get('zeta-products-v2','prod-1')['stock'];
$poor=$mkMarket('zp-poor','prod-1',6);check($poor['fare']>$bal($buyer['id']),'order ZetaPay saldo kurang: fare '.$poor['fare'].' di atas saldo '.$bal($buyer['id']));
$balBefore=$bal($buyer['id']);
rejects422(fn()=>$pay($poor,'zetapay'),'ZetaPay saldo kurang ditolak 422');
check($bal($buyer['id'])===$balBefore,'saldo tidak berubah setelah ZetaPay ditolak');
check($s->get('zeta-orders-v2','zp-poor')['paymentState']==='pending','order gagal bayar tetap pending');
check(count(array_filter($s->all('zeta-wallet-tx-v2'),fn($t)=>$t['kind']==='payment'&&($t['orderId']??'')==='zp-poor'))===0,'tidak ada walletTx payment untuk pembayaran gagal');
$poor=$cancel($s->get('zeta-orders-v2','zp-poor'),$buyer);
check($poor['status']==='cancelled'&&$poor['escrowState']==='none','batal order belum bayar: escrow tetap none');
check($s->get('zeta-products-v2','prod-1')['stock']===$stockBefore,'batal order belum bayar: stok kembali');
check(count(array_filter($s->all('zeta-wallet-tx-v2'),fn($t)=>$t['kind']==='refund'&&($t['orderId']??'')==='zp-poor'))===0,'batal order belum bayar: tanpa refund');
check($bal($buyer['id'])===$balBefore,'batal order belum bayar: saldo tidak berubah');
// ZetaPay sukses -> saldo berkurang tepat fare + walletTx payment; batal berbayar -> refund penuh + escrow refunded + stok kembali.
$stockBefore=$s->get('zeta-products-v2','prod-1')['stock'];$balBefore=$bal($buyer['id']);
$ok=$mkMarket('zp-ok','prod-1',1);check($ok['fare']===78000,'fare order ZetaPay sukses 78000');
$ok=$pay($ok,'zetapay');
check($bal($buyer['id'])===$balBefore-78000,'ZetaPay sukses: saldo berkurang tepat sebesar fare');
check(count(array_filter($s->all('zeta-wallet-tx-v2'),fn($t)=>$t['kind']==='payment'&&($t['orderId']??'')==='zp-ok'&&$t['amount']===-78000))===1,'ZetaPay sukses: walletTx payment tercatat');
check($ok['escrowState']==='held','ZetaPay sukses: escrow held');
$ok=$cancel($ok,$buyer);
check($bal($buyer['id'])===$balBefore,'batal order berbayar: saldo kembali utuh (refund)');
check($ok['escrowState']==='refunded','batal order berbayar: escrow refunded');
check($s->get('zeta-products-v2','prod-1')['stock']===$stockBefore,'batal order berbayar: stok kembali');
check(count(array_filter($s->all('zeta-wallet-tx-v2'),fn($t)=>$t['kind']==='refund'&&($t['orderId']??'')==='zp-ok'&&$t['amount']===78000))===1,'batal order berbayar: walletTx refund tercatat');
// Transisi ilegal ditolak; order tidak berubah.
$ill=$mkMarket('test-illegal','prod-1',1);$ill=$pay($ill,'qris');
rejects422(fn()=>$s->patch($buyer,[change('zeta-orders-v2','test-illegal',$ill,[...$ill,'status'=>'completed'])]),'lompat status pending->completed ditolak 422');
check($s->get('zeta-orders-v2','test-illegal')['status']==='pending','order ilegal tetap pending');
rejects422(fn()=>$s->patch($seller1,[change('zeta-orders-v2','test-illegal',$ill,[...$ill,'status'=>'food_ready'])]),'penjual market ke food_ready ditolak 422 (status dapur bukan untuk market)');
$ill=$cancel($s->get('zeta-orders-v2','test-illegal'),$buyer);
// Rantai legal market penuh.
$ch=$mkMarket('test-chain','prod-1',1);$ch=$pay($ch,'qris');$ch=$completeMarket($ch);
check($ch['status']==='completed'&&$ch['escrowState']==='released','rantai legal market pending->seller_confirmed->packed->driver_assigned->driver_arrived->in_transit->completed berhasil, escrow released');
// GRATISONGKIR server-side: gratis ongkir saja, tanpa ganda dengan gratis ongkir otomatis.
$cheap=$mkMarket('gratis-reg','prod-5',1,['promoCode'=>'GRATISONGKIR','shippingType'=>'reguler']);
check($cheap['fare']===25000,'GRATISONGKIR reguler: fare = subtotal 25000 (ongkir 12000 gratis)');
$ctrl=$mkMarket('gratis-ctrl','prod-5',1,['shippingType'=>'reguler']);
check($ctrl['fare']===37000,'tanpa promo: fare 25000 + ongkir 12000 = 37000');
$inst=$mkMarket('gratis-inst','prod-5',1,['promoCode'=>'GRATISONGKIR','shippingType'=>'instant']);
check($inst['fare']===25000,'GRATISONGKIR instant: fare = subtotal 25000 (ongkir 20000 gratis)');
$nodbl=$mkMarket('gratis-nodbl','prod-1',1,['promoCode'=>'GRATISONGKIR','shippingType'=>'reguler']);
check($nodbl['fare']===78000,'GRATISONGKIR subtotal >=30000: ongkir sudah 0, diskon 0, fare tetap 78000');
foreach(['gratis-reg','gratis-ctrl','gratis-inst','gratis-nodbl'] as $gid)$cancel($s->get('zeta-orders-v2',$gid),$buyer);
check($s->get('zeta-products-v2','prod-5')['stock']===60,'stok prod-5 kembali setelah batal keempat order uji ongkir');
// Batas waktu bayar 30 menit: sweep membatalkan order kedaluwarsa + stok kembali; order baru tidak ikut; bayar order kedaluwarsa ditolak.
$stockBefore=$s->get('zeta-products-v2','prod-1')['stock'];
$exp=$mkMarket('test-expire','prod-1',1);
$fresh=$mkMarket('test-expire-fresh','prod-1',1);
$s->put('zeta-orders-v2','test-expire',[...$exp,'createdAt'=>gmdate('c',time()-31*60)]);
check($s->expireUnpaidOrders()===1,'sweep kedaluwarsa membatalkan tepat 1 order');
$exp=$s->get('zeta-orders-v2','test-expire');
check($exp['status']==='cancelled'&&($exp['cancelReason']??'')==='expired','order >30 menit pending dibatalkan otomatis');
check($s->get('zeta-products-v2','prod-1')['stock']===$stockBefore-1,'stok order kedaluwarsa kembali (order fresh masih menahan 1)');
check($s->get('zeta-orders-v2','test-expire-fresh')['status']==='pending','order baru tidak ikut dibatalkan sweep');
$expCur=$s->get('zeta-orders-v2','test-expire');
rejects422(fn()=>$s->patch($buyer,[change('zeta-orders-v2','test-expire',$expCur,[...$expCur,'paymentState'=>'paid','paymentMethod'=>'qris'])]),'bayar order kedaluwarsa ditolak 422');
$cancel($s->get('zeta-orders-v2','test-expire-fresh'),$buyer);
check($s->get('zeta-products-v2','prod-1')['stock']===$stockBefore,'stok kembali penuh setelah order fresh dibatalkan');
// Retur COD: selesai + escrow tetap none, bisa retur, refund masuk saldo.
$cod=$mkMarket('test-cod','prod-1',1);$cod=$pay($cod,'cod');
check($cod['paymentState']==='cod'&&$cod['escrowState']==='none','COD: escrow tetap none (tidak pernah ditahan)');
$cod=$completeMarket($cod);
check($cod['status']==='completed'&&$cod['escrowState']==='none','COD selesai: escrow tetap none, bukan released palsu');
$retCod=['id'=>'ret-cod','orderId'=>'test-cod','reason'=>'Barang rusak/cacat','description'=>'Rusak saat tiba','status'=>'open'];
$s->patch($buyer,[change('zeta-returns-v2','ret-cod',null,$retCod)]);$rcCod=$s->get('zeta-returns-v2','ret-cod');
check($rcCod['refundAmount']===$cod['fare'],'retur COD dibuat dengan refund sebesar fare');
$balBefore=$bal($buyer['id']);
$decCod=[...$rcCod,'status'=>'approved','decisionNote'=>'Disetujui, refund diproses'];
$s->patch($seller1,[change('zeta-returns-v2','ret-cod',$rcCod,$decCod)]);
check($bal($buyer['id'])===$balBefore+$rcCod['refundAmount'],'retur COD disetujui: refund masuk saldo ZetaPay');
check($s->get('zeta-orders-v2','test-cod')['escrowState']==='refunded','retur COD: escrow menjadi refunded');
rejects422(fn()=>$s->patch($buyer,[change('zeta-returns-v2','ret-zpok',null,['id'=>'ret-zpok','orderId'=>'zp-ok','reason'=>'Berubah pikiran','description'=>'Sudah refund','status'=>'open'])]),'retur order batal berbayar yang sudah direfund ditolak 422');
$s->put('zeta-orders-v2','test-legacy-cancel',['id'=>'test-legacy-cancel','code'=>'LEGACY','type'=>'market','customerId'=>$buyer['id'],'storeIds'=>['seller-1'],'marketDetails'=>['items'=>[['productId'=>'prod-1','quantity'=>1]]],'status'=>'cancelled','paymentState'=>'paid','escrowState'=>'held','fare'=>78000,'createdAt'=>gmdate('c')]);
$s->patch($buyer,[change('zeta-returns-v2','ret-legacy',null,['id'=>'ret-legacy','orderId'=>'test-legacy-cancel','reason'=>'Barang tidak sesuai deskripsi','description'=>'Legacy belum refund','status'=>'open'])]);$rcLeg=$s->get('zeta-returns-v2','ret-legacy');
$balBefore=$bal($buyer['id']);
$s->patch($seller1,[change('zeta-returns-v2','ret-legacy',$rcLeg,[...$rcLeg,'status'=>'approved','decisionNote'=>'Disetujui, refund legacy diproses'])]);
check($bal($buyer['id'])===$balBefore+78000,'retur legacy batal berbayar: refund tetap dikredit ke pembeli');
check($s->get('zeta-orders-v2','test-legacy-cancel')['escrowState']==='refunded','retur legacy: escrow menjadi refunded');
// Escrow ride juga lepas saat completed (semua tipe, bukan hanya market/food).
$ride=['id'=>'test-ride','code'=>'RIDE-TEST','type'=>'ride','title'=>'Uji ride','customerId'=>$buyer['id'],'storeIds'=>[],'pickupCoordinates'=>['lat'=>-6.2,'lng'=>106.84],'destinationCoordinates'=>['lat'=>-6.21,'lng'=>106.85],'fare'=>1,'status'=>'pending','paymentState'=>'pending','paymentMethod'=>'qris'];
$s->patch($buyer,[change('zeta-orders-v2','test-ride',null,$ride)]);$ro=$s->get('zeta-orders-v2','test-ride');
$ro=$pay($ro,'qris');check($ro['escrowState']==='held','ride dibayar: escrow held');
check($ro['status']==='driver_assigned'&&($ro['driverAutoAssigned']??false)===true,'ride dibayar: driver simulasi langsung ditugaskan (v2.6.6 dispatch)');
$roA=[...$ro,'status'=>'driver_arrived'];$s->patch($admin,[change('zeta-orders-v2','test-ride',$ro,$roA)]);$ro=$s->get('zeta-orders-v2','test-ride');
$roA=[...$ro,'status'=>'in_transit'];$s->patch($admin,[change('zeta-orders-v2','test-ride',$ro,$roA)]);$ro=$s->get('zeta-orders-v2','test-ride');
$roA=[...$ro,'status'=>'completed'];$s->patch($buyer,[change('zeta-orders-v2','test-ride',$ro,$roA)]);$ro=$s->get('zeta-orders-v2','test-ride');
check($ro['escrowState']==='released','ride selesai: escrow released (semua tipe)');
// --- v2.6: pecah toko, cashback, tip, flash sale, validasi ulasan ---
$pts=fn()=>array_values(array_filter($s->users(),fn($u)=>$u['id']===$buyer['id']))[0]['zetaPoints'];
$mkMarketMulti=function(string $id,array $items,array $checkout=[])use($s,$buyer){$o=['id'=>$id,'code'=>$id,'type'=>'market','title'=>'Uji','customerId'=>$buyer['id'],'storeIds'=>[],'marketDetails'=>['sellerName'=>'','items'=>$items],'pickupCoordinates'=>['lat'=>-6.2,'lng'=>106.84],'destinationCoordinates'=>['lat'=>-6.2,'lng'=>106.84],'fare'=>1,'status'=>'pending','paymentState'=>'pending','paymentMethod'=>'qris'];if($checkout)$o['checkout']=$checkout;$s->patch($buyer,[change('zeta-orders-v2',$id,null,$o)]);return $s->get('zeta-orders-v2',$id);};
$todayWib=(new DateTimeImmutable('now',new DateTimeZone('Asia/Jakarta')))->format('Y-m-d');
check(count($s->snapshot($buyer)['data']['zeta-flash-sale-v1']??[])===3,'flash sale terlihat di snapshot pembeli');
$flashSeed=$s->get('zeta-flash-sale-v1','flash-1');
check($flashSeed!==null&&($flashSeed['productId']??'')==='prod-1'&&($flashSeed['promoPrice']??0)===59000,'flash sale seed: flash-1 untuk prod-1 harga promo 59000');
check(($flashSeed['day']??'')===$todayWib,'flash sale seed: hari tersimpan adalah hari ini (WIB)');
// Pecah toko: 2 toko, ongkir per toko (seller-1 subtotal 78000 >=30000 ongkir 0; seller-3 subtotal 25000 ongkir 12000).
$sp=$mkMarketMulti('split-1',[['productId'=>'prod-1','quantity'=>1,'price'=>1],['productId'=>'prod-5','quantity'=>1,'price'=>1]],['shippingType'=>'reguler']);
check(str_starts_with($sp['groupId']??'','group-')&&($sp['groupCount']??0)===2&&($sp['groupIndex']??0)===1,'split: order utama punya groupId/groupCount 2/groupIndex 1');
check($sp['storeIds']===['seller-1']&&$sp['fare']===78000&&($sp['subtotal']??0)===78000,'split: order utama hanya toko seller-1, fare 78000, subtotal 78000');
$sibs=array_values(array_filter($s->all('zeta-orders-v2'),fn($o)=>($o['groupId']??'')===$sp['groupId']&&$o['id']!==$sp['id']));
check(count($sibs)===1,'split: tepat 1 order saudara dibuat');
$sib=$sibs[0];
check($sib['storeIds']===['seller-3']&&$sib['fare']===37000&&($sib['groupIndex']??0)===2&&($sib['groupCount']??0)===2,'split: saudara hanya toko seller-3, fare 37000 (25000 + ongkir 12000), groupIndex 2');
check(count($sib['marketDetails']['items'])===1&&$sib['marketDetails']['items'][0]['productId']==='prod-5','split: saudara hanya berisi item tokonya');
check(($sib['subtotal']??0)===25000&&($sp['cashbackBase']??null)===78000&&($sib['cashbackBase']??null)===25000,'split: subtotal dan cashbackBase tersimpan per toko');
check(str_starts_with($sib['id'],'ord-')&&preg_match('/^MKT-\d{6}-\d{4}$/',$sib['code']??'')===1,'split: id dan kode saudara seformat frontend (ord-... / MKT-YYMMDD-XXXX)');
check($sib['status']==='pending'&&$sib['paymentState']==='pending'&&$sib['escrowState']==='none'&&($sib['createdAt']??'')!=='' ,'split: saudara pending/belum bayar dengan createdAt sendiri');
$cancel($sp,$buyer);$cancel($sib,$buyer);
// Pecah toko + DISKON50 proporsional: subtotal gabungan 367000, diskon 183500.
$sp2=$mkMarketMulti('split-2',[['productId'=>'prod-1','quantity'=>1,'price'=>1],['productId'=>'prod-2','quantity'=>1,'price'=>1]],['shippingType'=>'reguler','promoCode'=>'DISKON50']);
$expP1=(int)round(183500*78000/367000);$expP2=183500-$expP1;
check($sp2['fare']===78000-$expP1,'split DISKON50: fare utama = 78000 - pangsa promo '.$expP1);
$sibs2=array_values(array_filter($s->all('zeta-orders-v2'),fn($o)=>($o['groupId']??'')===$sp2['groupId']&&$o['id']!==$sp2['id']));
check(count($sibs2)===1&&$sibs2[0]['fare']===289000-$expP2,'split DISKON50: fare saudara = 289000 - pangsa promo '.$expP2);
check($sp2['fare']+$sibs2[0]['fare']===367000-183500,'split DISKON50: total fare = subtotal gabungan - diskon');
$cancel($sp2,$buyer);$cancel($sibs2[0],$buyer);
// Pecah toko + koin proporsional: koin 2500 dipotong sekali dari pembeli.
$ptsBefore=$pts();
$sp3=$mkMarketMulti('split-3',[['productId'=>'prod-1','quantity'=>1,'price'=>1],['productId'=>'prod-5','quantity'=>1,'price'=>1]],['shippingType'=>'reguler','useCoins'=>true]);
$expC1=(int)round(2500*78000/103000);$expC2=2500-$expC1;
check($pts()===$ptsBefore-2500,'split koin: poin pembeli berkurang tepat 2500 (sekali, bukan per toko)');
check($sp3['fare']===78000-$expC1,'split koin: fare utama = 78000 - pangsa koin '.$expC1);
$sibs3=array_values(array_filter($s->all('zeta-orders-v2'),fn($o)=>($o['groupId']??'')===$sp3['groupId']&&$o['id']!==$sp3['id']));
check(count($sibs3)===1&&$sibs3[0]['fare']===25000-$expC2+12000,'split koin: fare saudara = 25000 - pangsa koin '.$expC2.' + ongkir 12000');
$cancel($sp3,$buyer);$cancel($sibs3[0],$buyer);
// Satu toko tidak berubah.
$single=$mkMarket('single-v26','prod-1',1);
check(!isset($single['groupId'])&&!isset($single['groupCount'])&&!isset($single['groupIndex'])&&$single['fare']===78000,'single-store: tanpa groupId, fare sama seperti sebelumnya');
check(($single['subtotal']??0)===78000&&($single['cashbackBase']??null)===78000,'single-store: subtotal dan cashbackBase tersimpan');
$cancel($single,$buyer);
// Cashback market: 1% dari 78000 = 780, sekali saja.
$cb=$mkMarket('cb-1','prod-1',1);$cb=$pay($cb,'qris');$ptsBefore=$pts();
$cb=$completeMarket($cb);
check($cb['status']==='completed'&&($cb['cashbackEarned']??null)===780&&($cb['cashbackCredited']??null)===true,'cashback: 1% dari 78000 = 780 saat selesai dibayar');
check($pts()===$ptsBefore+780,'cashback: poin pembeli bertambah 780');
check(count(array_filter($s->all('zeta-wallet-tx-v2'),fn($t)=>$t['kind']==='cashback'&&($t['orderId']??'')==='cb-1'&&$t['amount']===780))===1,'cashback: walletTx cashback tercatat sekali');
$cur=$s->get('zeta-orders-v2','cb-1');$s->patch($buyer,[change('zeta-orders-v2','cb-1',$cur,$cur)]);
check($pts()===$ptsBefore+780&&count(array_filter($s->all('zeta-wallet-tx-v2'),fn($t)=>$t['kind']==='cashback'&&($t['orderId']??'')==='cb-1'))===1,'cashback: patch ulang tidak memberi cashback ganda');
// Order batal tidak dapat cashback.
$cbx=$mkMarket('cb-cancel','prod-1',1);$cbx=$pay($cbx,'qris');$ptsBefore=$pts();$cbx=$cancel($cbx,$buyer);
check(count(array_filter($s->all('zeta-wallet-tx-v2'),fn($t)=>$t['kind']==='cashback'&&($t['orderId']??'')==='cb-cancel'))===0&&$pts()===$ptsBefore,'cashback: order batal tidak dapat cashback');
// Tip: ride diterima, ditambah ke fare; market ditolak; bukan kelipatan 500 / di atas 50000 ditolak; tidak bisa ditulis ulang.
$rideTip=['id'=>'ride-tip','code'=>'RIDE-TIP','type'=>'ride','title'=>'Uji tip','customerId'=>$buyer['id'],'storeIds'=>[],'pickupCoordinates'=>['lat'=>-6.2,'lng'=>106.84],'destinationCoordinates'=>['lat'=>-6.21,'lng'=>106.85],'fare'=>1,'status'=>'pending','paymentState'=>'pending','paymentMethod'=>'qris','tip'=>5000];
$s->patch($buyer,[change('zeta-orders-v2','ride-tip',null,$rideTip)]);$rt=$s->get('zeta-orders-v2','ride-tip');
$baseFare=ZetaStore::fare('ride',$rt['distanceKm']);
check((int)$rt['fare']===(int)$baseFare+5000&&($rt['tip']??null)===5000&&($rt['subtotal']??null)===0&&($rt['cashbackBase']??null)===(int)$baseFare,'tip: ride fare = tarif dasar + tip 5000, subtotal 0, cashbackBase tarif tanpa tip');
rejects422(fn()=>$s->patch($buyer,[change('zeta-orders-v2','ride-tip-bad',null,[...$rideTip,'id'=>'ride-tip-bad','tip'=>5050])]),'tip bukan kelipatan 500 ditolak 422');
rejects422(fn()=>$s->patch($buyer,[change('zeta-orders-v2','ride-tip-bad2',null,[...$rideTip,'id'=>'ride-tip-bad2','tip'=>60000])]),'tip di atas 50000 ditolak 422');
rejects422(fn()=>$s->patch($buyer,[change('zeta-orders-v2','mkt-tip',null,['id'=>'mkt-tip','code'=>'MKT-TIP','type'=>'market','customerId'=>$buyer['id'],'storeIds'=>['seller-1'],'marketDetails'=>['items'=>[['productId'=>'prod-1','quantity'=>1,'price'=>1]]],'fare'=>1,'tip'=>5000])]),'tip untuk market ditolak 422');
$cur=$s->get('zeta-orders-v2','ride-tip');
rejects(fn()=>$s->patch($buyer,[change('zeta-orders-v2','ride-tip',$cur,[...$cur,'tip'=>10000])]),'tip tidak bisa ditulis ulang');
// Cashback ride COD: 1% dari tarif tanpa tip (9000 -> 90).
$rt=$pay($rt,'cod');
check($rt['status']==='driver_assigned'&&($rt['driverAutoAssigned']??false)===true,'ride COD dibayar: driver simulasi langsung ditugaskan (v2.6.6 dispatch)');
$rtA=[...$rt,'status'=>'driver_arrived'];$s->patch($admin,[change('zeta-orders-v2','ride-tip',$rt,$rtA)]);$rt=$s->get('zeta-orders-v2','ride-tip');
$rtA=[...$rt,'status'=>'in_transit'];$s->patch($admin,[change('zeta-orders-v2','ride-tip',$rt,$rtA)]);$rt=$s->get('zeta-orders-v2','ride-tip');
$ptsBefore=$pts();
$rtA=[...$rt,'status'=>'completed'];$s->patch($buyer,[change('zeta-orders-v2','ride-tip',$rt,$rtA)]);$rt=$s->get('zeta-orders-v2','ride-tip');
check($rt['status']==='completed'&&($rt['cashbackEarned']??null)===(int)floor($baseFare*0.01)&&$pts()===$ptsBefore+(int)floor($baseFare*0.01),'cashback ride COD: 1% dari tarif tanpa tip');
check(count(array_filter($s->all('zeta-wallet-tx-v2'),fn($t)=>$t['kind']==='cashback'&&($t['orderId']??'')==='ride-tip'))===1,'cashback ride COD: walletTx cashback tercatat');
// Flash sale: harga promo dipakai, kuota berkurang; tanpa flashSaleId harga katalog; produk salah ditolak; kuota habis ditolak; sapuan harian reset.
$fl=$mkMarketMulti('flash-1',[['productId'=>'prod-1','quantity'=>1,'price'=>78000,'flashSaleId'=>'flash-1']],['shippingType'=>'reguler']);
check($fl['marketDetails']['items'][0]['price']===59000&&$fl['fare']===59000,'flash sale: harga promo 59000 dipakai, bukan harga katalog');
check($s->get('zeta-flash-sale-v1','flash-1')['quotaLeft']===($flashSeed['quotaLeft']??20)-1,'flash sale: kuota berkurang 1');
$noflash=$mkMarketMulti('flash-nf',[['productId'=>'prod-1','quantity'=>1,'price'=>78000]],['shippingType'=>'reguler']);
check($noflash['marketDetails']['items'][0]['price']===78000,'flash sale: tanpa flashSaleId harga tetap katalog 78000');
rejects422(fn()=>$mkMarketMulti('flash-wrong',[['productId'=>'prod-5','quantity'=>1,'price'=>25000,'flashSaleId'=>'flash-1']],['shippingType'=>'reguler']),'flash sale: flashSaleId produk lain ditolak 422');
$s->put('zeta-flash-sale-v1','flash-1',[...$s->get('zeta-flash-sale-v1','flash-1'),'quotaLeft'=>1,'quotaTotal'=>1]);
$fl2=$mkMarketMulti('flash-2',[['productId'=>'prod-1','quantity'=>1,'price'=>78000,'flashSaleId'=>'flash-1']],['shippingType'=>'reguler']);
check($s->get('zeta-flash-sale-v1','flash-1')['quotaLeft']===0,'flash sale: kuota terakhir terpakai jadi 0');
rejects422(fn()=>$mkMarketMulti('flash-3',[['productId'=>'prod-1','quantity'=>1,'price'=>78000,'flashSaleId'=>'flash-1']],['shippingType'=>'reguler']),'flash sale: kuota habis ditolak 422');
$s->put('zeta-flash-sale-v1','flash-1',[...$s->get('zeta-flash-sale-v1','flash-1'),'day'=>'2000-01-01','quotaLeft'=>0]);
$fl4=$mkMarketMulti('flash-4',[['productId'=>'prod-1','quantity'=>1,'price'=>78000,'flashSaleId'=>'flash-1']],['shippingType'=>'reguler']);
$flashAfter=$s->get('zeta-flash-sale-v1','flash-1');
check($flashAfter['day']===$todayWib&&$flashAfter['quotaLeft']===0,'flash sale: sapuan harian reset hari + kuota, lalu order memakai 1 kuota');
// Validasi ulasan: driverId harus driver pesanan; restaurantId harus toko pesanan.
$rv=$mkMarket('rev-1','prod-1',1);$rv=$pay($rv,'qris');$rv=$completeMarket($rv);
rejects422(fn()=>$s->patch($buyer,[change('zeta-orders-v2','rev-1',$rv,[...$rv,'review'=>['rating'=>5,'comment'=>'Bagus','driverId'=>'driver-2']])]),'ulasan driverId bukan driver pesanan ditolak 422');
$rvDriver=$rv['driverId']??'';$rvOk=[...$rv,'review'=>['rating'=>5,'comment'=>'Bagus','driverId'=>$rvDriver]];$s->patch($buyer,[change('zeta-orders-v2','rev-1',$rv,$rvOk)]);$rv=$s->get('zeta-orders-v2','rev-1');
check(($rv['review']['driverId']??'')===$rvDriver&&$rvDriver!=='','ulasan driverId yang benar tersimpan'); // v2.6.6: driver pesanan kini mitra simulasi, bukan akun driver demo
rejects422(fn()=>$s->patch($buyer,[change('zeta-orders-v2','rev-1',$rv,[...$rv,'review'=>['rating'=>5,'comment'=>'Bagus','restaurantId'=>'resto-2']])]),'ulasan restaurantId bukan toko pesanan ditolak 422');
$rvOk2=[...$rv,'review'=>[...$rv['review'],'restaurantId'=>'seller-1']];$s->patch($buyer,[change('zeta-orders-v2','rev-1',$rv,$rvOk2)]);$rv=$s->get('zeta-orders-v2','rev-1');
check(($rv['review']['restaurantId']??'')==='seller-1','ulasan restaurantId toko pesanan tersimpan');
$s->put('zeta-orders-v2','rev-food',['id'=>'rev-food','code'=>'REV-FOOD','type'=>'food','customerId'=>$buyer['id'],'storeIds'=>['resto-1'],'foodDetails'=>['items'=>[['productId'=>'food-1','quantity'=>1]]],'status'=>'completed','paymentState'=>'paid','escrowState'=>'released','fare'=>40000,'subtotal'=>32000,'cashbackBase'=>32000,'createdAt'=>gmdate('c')]);
$fr=$s->get('zeta-orders-v2','rev-food');
rejects422(fn()=>$s->patch($buyer,[change('zeta-orders-v2','rev-food',$fr,[...$fr,'review'=>['rating'=>5,'comment'=>'Enak','restaurantId'=>'resto-2']])]),'ulasan food restaurantId toko lain ditolak 422');
$frOk=[...$fr,'review'=>['rating'=>5,'comment'=>'Enak','restaurantId'=>'resto-1']];$s->patch($buyer,[change('zeta-orders-v2','rev-food',$fr,$frOk)]);
check(($s->get('zeta-orders-v2','rev-food')['review']['restaurantId']??'')==='resto-1','ulasan food restaurantId benar tersimpan');
echo "Total $count pemeriksaan lulus.\n";
