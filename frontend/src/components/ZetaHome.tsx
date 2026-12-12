import React, {useEffect, useState} from 'react';
import { ArrowUpRight, Bike, CarFront, UtensilsCrossed, Package, ShoppingBag, Wallet, MapPin, Star, Plus, Check, Timer, Zap } from 'lucide-react';
import type { FlashSaleItem, MarketProduct, MenuItem, ServiceModule, UserProfile } from '../types';
import { formatRupiah } from '../utils/pricing';
import { formatCountdown, msUntilEndOfDayWib, todaysFlashItems } from '../utils/catalogFilters';
import '../flash-sale.css';
import cityImage from '../assets/images/hero_rasynava_lifestyle_1792062288379.jpg';
import foodImage from '../assets/images/food_navafood_nasgor_1792062315905.jpg';
import deliveryImage from '../assets/images/food_delivery_banner_1792209384569.jpg';

interface Props {
  onModuleChange:(m:ServiceModule)=>void;
  currentUser:UserProfile|null; onOpenLogin:()=>void; onOpenTopUp:()=>void;
  categories:string[]; activeCategory:string; onSelectCategory:(c:string)=>void;
  flashSaleItems?:FlashSaleItem[]; products?:MarketProduct[];
  onAddToCart?:(p:MarketProduct,quantity?:number,flashSaleId?:string)=>void;
  onFlashBuy?:(p:MarketProduct,flashSaleId:string)=>void;
}
export function ZetaHome({onModuleChange,currentUser,onOpenLogin,onOpenTopUp,categories,activeCategory,onSelectCategory,flashSaleItems=[],products=[],onAddToCart,onFlashBuy}:Props) {
  const services = [
    {id:'market',name:'Belanja',detail:'Temukan barang pilihan',icon:ShoppingBag},
    {id:'food',name:'Makanan',detail:'Menu favorit, diantar',icon:UtensilsCrossed},
    {id:'ride',name:'Motor',detail:'Berangkat lebih praktis',icon:Bike},
    {id:'car',name:'Mobil',detail:'Nyaman sepanjang jalan',icon:CarFront},
    {id:'send',name:'Kirim barang',detail:'Antar paket dalam kota',icon:Package},
  ] as const;
  return <div className="z-container z-home-intro">
    <div className="z-welcome"><span>Kebutuhanmu, dekat denganmu.</span><span>Jakarta dan sekitarnya <MapPin size={13}/></span></div>
    <section className="z-hero" aria-labelledby="home-title">
      <div className="z-hero-copy"><h1 id="home-title">Banyak rencana.<br/><span className="z-accent-text">Satu tempat.</span></h1><p>Dari barang incaran, makan siang, sampai perjalanan pulang. Semua bisa diurus hari ini, mulai dari sini.</p><button className="z-button z-button-accent" onClick={()=>onModuleChange('market')}>Mulai belanja <ArrowUpRight size={19}/></button></div>
      <div className="z-hero-photo"><img src={cityImage} width="1376" height="768" fetchPriority="high" alt="Aktivitas sehari-hari di kawasan stasiun Jakarta"/><span className="z-photo-note">Ada untuk keseharianmu.</span></div>
    </section>
    <section className="z-services" aria-label="Pilih kebutuhanmu">{services.map(s=><button key={s.id} onClick={()=>onModuleChange(s.id)}><span className="z-service-icon"><s.icon size={25} strokeWidth={1.7}/></span><span><strong>{s.name}</strong><small>{s.detail}</small></span></button>)}</section>
    <div className="z-wallet-strip"><div className="z-wallet-label"><Wallet size={22}/><strong>ZetaPay</strong><span>{currentUser ? formatRupiah(currentUser.zetaPayBalance) : 'Satu saldo untuk kebutuhanmu'}</span>{currentUser && <span>Poin: {currentUser.zetaPoints.toLocaleString('id-ID')}</span>}</div><button className="z-text-button" onClick={currentUser?onOpenTopUp:onOpenLogin}>{currentUser ? 'Isi saldo' : 'Masuk untuk lihat saldo'}</button></div>
    <ZetaFlashSale items={flashSaleItems} products={products} onAddToCart={onAddToCart} onFlashBuy={onFlashBuy} />
    <section className="z-container z-home-categories" aria-labelledby="home-categories-title">
      <div className="z-section-heading"><div><h2 id="home-categories-title">Cari berdasarkan kategori</h2></div></div>
      <div className="z-category-chips" role="group" aria-label="Kategori produk">{['Semua',...categories].map(c=>{const n=c==='Semua'?products.length:products.filter(p=>p.category===c).length;return <button key={c} aria-pressed={c===activeCategory} onClick={()=>onSelectCategory(c)}>{c} <span className="z-chip-count">{n}</span></button>;})}</div>
      <p className="z-muted">Ketuk kategori untuk memfilter katalog di bawah.</p>
    </section>
    <section className="z-container z-how" aria-labelledby="how-title">
      <div className="z-section-heading"><div><h2 id="how-title">Dari pilih layanan sampai pesanan tiba</h2></div></div>
      <ol className="z-how-list">
        <li><strong>Pilih layanan</strong><span>Belanja, Makanan, Motor, Mobil, atau Kirim barang dari beranda.</span></li>
        <li><strong>Pesan dan bayar</strong><span>Checkout pakai ZetaPay, QRIS, transfer, atau COD.</span></li>
        <li><strong>Lacak sampai tiba</strong><span>Pantau status pesanan dari halaman Pesanan, diperbarui tiap beberapa detik.</span></li>
      </ol>
    </section>
  </div>;
}
export function ZetaFlashSale({items,products,onAddToCart,onFlashBuy}:{items:FlashSaleItem[];products:MarketProduct[];onAddToCart?:(p:MarketProduct,quantity?:number,flashSaleId?:string)=>void;onFlashBuy?:(p:MarketProduct,flashSaleId:string)=>void}){
  const [now,setNow]=useState(()=>new Date());
  const [addedId,setAddedId]=useState('');
  const [showAll,setShowAll]=useState(false);
  useEffect(()=>{const t=setInterval(()=>setNow(new Date()),1000);return ()=>clearInterval(t);},[]);
  const remaining=msUntilEndOfDayWib(now);
  const todays=todaysFlashItems(items,now);
  // Hanya item yang produknya masih ada di katalog yang bisa dibeli.
  const entries=todays.map(f=>({flash:f,product:products.find(p=>p.id===f.productId)})).filter((e):e is {flash:FlashSaleItem;product:MarketProduct}=>!!e.product);
  const visible=showAll?entries:entries.slice(0,3);
  if(remaining<=0||entries.length===0){
    return <section className="z-container z-flash-sale" aria-labelledby="flash-sale-title">
      <div className="z-flash-ended"><h2 id="flash-sale-title">Flash Sale</h2><p>Flash sale hari ini sudah berakhir. Cek lagi besok — kuota baru dibuka setiap hari.</p></div>
    </section>;
  }
  return <section className="z-container z-flash-sale" aria-labelledby="flash-sale-title">
    <div className="z-flash-banner">
      <div className="z-flash-banner-copy">
        <span className="z-flash-banner-kicker"><Zap size={15}/> Promo hari ini</span>
        <strong className="z-flash-banner-title">FLASH SALE</strong>
        <span className="z-flash-banner-sub">Harga Rupiah &bull; Kuota terbatas &bull; Berakhir 23:59 WIB</span>
      </div>
      <span className="z-flash-countdown"><Timer size={15}/> Berakhir dalam {formatCountdown(remaining)}</span>
    </div>
    <div className="z-flash-body">
      <div className="z-section-heading"><div><h2 id="flash-sale-title">{showAll?'Semua Flash Sale':'Flash Sale'}</h2></div>{showAll?<button className="z-text-button" onClick={()=>setShowAll(false)}>Kembali</button>:<div style={{display:'flex',alignItems:'center',gap:'8px'}}><span className="z-muted">Berakhir 23:59 WIB</span><button className="z-text-button" onClick={()=>setShowAll(true)}>Lihat semua</button></div>}</div>
      <p className="z-flash-note">{showAll?'Semua item flash sale hari ini.':'Harga promo hanya hari ini, selama kuota masih ada.'}</p>
      <div className="z-flash-grid">{visible.map(({flash,product})=>{
        const soldOut=flash.quotaLeft<=0||product.stock===0;
        const leftPct=flash.quotaTotal>0?Math.round((flash.quotaLeft/flash.quotaTotal)*100):0;
        // Diskon flash = harga promo vs harga normal produk (yang dicoret di kartu).
        const flashDiscount=product.price>0?Math.round((1-flash.promoPrice/product.price)*100):0;
        return <article className="z-flash-card" key={flash.id}>
          <div className="z-flash-media">{product.imageUrl?<img src={product.imageUrl} width="360" height="270" loading="lazy" alt={product.name}/>:<span className="z-flash-media-fallback"><Package size={48}/></span>}{flashDiscount>0&&<span className="z-discount">−{flashDiscount}%</span>}</div>
          <span className="z-flash-seller">{product.sellerName}</span>
          <h3>{product.name}</h3>
          <div className="z-flash-price"><strong>{formatRupiah(flash.promoPrice)}</strong><del>{formatRupiah(product.price)}</del></div>
          <span className="z-flash-quota">Sisa {flash.quotaLeft} dari {flash.quotaTotal}</span>
          <span className="z-flash-bar" aria-hidden="true"><i style={{width:`${leftPct}%`}}/></span>
          <button className="z-button z-button-accent" style={{minHeight:44}} disabled={soldOut||(!onAddToCart&&!onFlashBuy)} onClick={()=>{if(onFlashBuy){onFlashBuy(product,flash.id);}else{onAddToCart?.(product,1,flash.id);}setAddedId(flash.id);}}>{addedId===flash.id?<><Check size={17}/> Ditambahkan</>:soldOut?'Kuota habis':<><Zap size={17}/> Beli</>}</button>
        </article>;})}</div>
    </div>
    <span role="status" className="z-sr">{addedId ? 'Produk flash sale ditambahkan ke keranjang dengan harga promo.' : ''}</span>
  </section>;
}
export function ZetaFoodPreview({items,onExplore}:{items:MenuItem[];onExplore:()=>void}){
  return <section className="z-container z-food-preview" aria-labelledby="food-preview-title">
    <div className="z-section-heading"><div><h2 id="food-preview-title">Mau makan apa hari ini?</h2></div><button className="z-text-button" onClick={onExplore}>Jelajahi makanan</button></div>
    <div className="z-food-grid">{items.slice(0,2).map((item,i)=><button key={item.id} className="z-food-card" onClick={onExplore}><img src={i===0?foodImage:deliveryImage} width="320" height="220" loading="lazy" alt={item.name}/><span className="z-food-copy"><small>{item.restaurantName}</small><strong>{item.name}</strong><span><Star size={13}/>{item.rating} <span className="z-muted">· {item.estimatedMinutes} menit</span></span><b>{formatRupiah(item.price)}</b></span><span className="z-food-plus"><Plus size={20}/></span></button>)}</div>
  </section>;
}
