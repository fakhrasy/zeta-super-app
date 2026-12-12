import React, {useEffect, useState} from 'react';
import {ArrowRight, Heart, Star, Plus, Minus, Check, SearchX, Package, Truck} from 'lucide-react';
import type {FlashSaleItem, MarketProduct, UnifiedOrder, UserProfile} from '../types';
import {formatRupiah} from '../utils/pricing';
import {FREE_SHIPPING_MIN, SHIPPING_FEES} from '../utils/cart';
import {productRating} from '../utils/reviews';
import {applyCatalogFilters, catalogCities, CATALOG_SORTS, parsePriceInput, todaysFlashItems} from '../utils/catalogFilters';
import {showCashbackTag} from '../utils/productTags';
import {ProductDetailModal} from './modals/ProductDetailModal';
import '../flash-sale.css';

interface Props {products:MarketProduct[];onAddToCart:(p:MarketProduct,quantity?:number,flashSaleId?:string,variant?:string)=>void;onDirectBuy?:(p:MarketProduct,quantity:number,variant?:string)=>void;searchFilter:string;compact?:boolean;initialCategory?:string;initialCity?:string;orders:UnifiedOrder[];favorites:string[];onToggleFavorite:(id:string)=>void;onOpenStore:(sellerId:string)=>void;currentUser:UserProfile|null;onReplyReview:(orderId:string,text:string)=>void;flashSaleItems?:FlashSaleItem[];/** Jumlah per produk di keranjang (tanpa item flash sale) — untuk stepper di kartu. */cartQuantities?:Record<string,number>;onUpdateCartQuantity?:(productId:string,quantity:number)=>void}
export function ZetaCatalog({products,onAddToCart,onDirectBuy,searchFilter,compact=false,initialCategory,initialCity,orders,favorites,onToggleFavorite,onOpenStore,currentUser,onReplyReview,flashSaleItems=[],cartQuantities={},onUpdateCartQuantity}:Props){
  const [category,setCategory]=useState(initialCategory ?? 'Semua');
  useEffect(()=>{if(initialCategory!==undefined) setCategory(initialCategory);},[initialCategory]);
  const [sort,setSort]=useState('Pilihan Zeta');
  const [onlyFavorites,setOnlyFavorites]=useState(false);
  const [minPrice,setMinPrice]=useState('');
  const [maxPrice,setMaxPrice]=useState('');
  const [minRating,setMinRating]=useState('');
  // Kota awal dari lokasi layanan header (App -> AppMain -> sini); pola
  // sama seperti initialCategory: header yang mengubah pilihan menimpa
  // filter lokal, tapi dropdown kota di katalog tetap bisa diubah sendiri
  // dan "Reset filter" tetap mengembalikan ke 'Semua'.
  const [city,setCity]=useState(initialCity ?? 'Semua');
  useEffect(()=>{if(initialCity!==undefined) setCity(initialCity);},[initialCity]);
  const [selected,setSelected]=useState<MarketProduct|null>(null);
  const [added,setAdded]=useState('');
  // "Ditambahkan" hanya umpan balik sesaat: begitu qty produk kembali 0
  // (dihapus lewat stepper di kartu atau dari keranjang), tombol kartu
  // harus kembali "+ Keranjang" — jangan nyangkut hijau "Ditambahkan".
  useEffect(()=>{ if(added && (cartQuantities[added]||0)===0) setAdded(''); },[cartQuantities,added]);
  const categories=['Semua',...new Set(products.map(p=>p.category))];
  const cities=catalogCities(products);
  const resetFilters=()=>{setCategory('Semua');setOnlyFavorites(false);setSort('Pilihan Zeta');setMinPrice('');setMaxPrice('');setMinRating('');setCity('Semua');};
  // Badge hanya untuk produk yang masuk flash sale hari ini dan kuotanya masih ada.
  const flashByProduct=new Map(todaysFlashItems(flashSaleItems).map(f=>[f.productId,f]));
  let filtered=applyCatalogFilters(products,orders,favorites,{searchText:searchFilter,category,onlyFavorites,minPrice:parsePriceInput(minPrice),maxPrice:parsePriceInput(maxPrice),minRating:minRating===''?null:Number(minRating),city,sort});
  if(compact) filtered=filtered.slice(0,6);
  return <section className="z-container z-catalog" id="marketplace-grid" aria-labelledby="catalog-title">
    <div className="z-section-heading"><div><h2 id="catalog-title">{onlyFavorites?'Produk favoritmu':searchFilter?`Hasil untuk “${searchFilter}”`:'Barang bagus, harga pas.'}</h2></div><span className="z-muted z-count">{filtered.length} produk</span></div>
    <div className="z-catalog-controls"><div className="z-category-tabs" aria-label="Kategori produk">{categories.map(c=><button aria-pressed={c===category} key={c} onClick={()=>setCategory(c)}>{c==='Elektronik & Gadget'?'Elektronik':c==='Fashion & Busana'?'Fashion':c==='Kesehatan & Madu'?'Kesehatan':c}</button>)}</div><button className="z-button z-button-secondary" style={{minHeight:44,whiteSpace:'nowrap'}} aria-label="Tampilkan produk favorit" aria-pressed={onlyFavorites} onClick={()=>setOnlyFavorites(!onlyFavorites)}><Heart size={18} fill={onlyFavorites?'currentColor':'none'}/> Favorit</button></div>
    <div className="z-filters" aria-label="Filter lanjutan">
      <span className="z-filter-field"><label htmlFor="filter-min-price">Harga min (Rp)</label><input id="filter-min-price" type="number" inputMode="numeric" min={0} value={minPrice} onChange={e=>setMinPrice(e.target.value)} placeholder="0"/></span>
      <span className="z-filter-field"><label htmlFor="filter-max-price">Harga maks (Rp)</label><input id="filter-max-price" type="number" inputMode="numeric" min={0} value={maxPrice} onChange={e=>setMaxPrice(e.target.value)} placeholder="Tanpa batas"/></span>
      <span className="z-filter-field"><label htmlFor="filter-min-rating">Rating minimum</label><select id="filter-min-rating" value={minRating} onChange={e=>setMinRating(e.target.value)}><option value="">Semua</option><option value="4">4+</option><option value="4.5">4.5+</option></select></span>
      {minRating!=='' && <span className="z-filter-hint">Hanya produk berulasan.</span>}
      <span className="z-filter-field"><label htmlFor="filter-city">Kota</label><select id="filter-city" value={city} onChange={e=>setCity(e.target.value)}><option value="Semua">Semua kota</option>{cities.map(c=><option key={c} value={c}>{c}</option>)}</select></span>
      <button className="z-button z-button-secondary z-filter-reset" style={{minHeight:44}} onClick={resetFilters}>Reset filter</button>
    </div>
    <div className="z-sort"><span>Urutkan:</span>{CATALOG_SORTS.map(s=><button key={s} style={{minHeight:44}} onClick={()=>setSort(s)} aria-pressed={s===sort}>{s}</button>)}</div>
    {filtered.length===0 ? <div className="z-empty"><SearchX size={35}/><h3>Belum ada produk yang cocok.</h3><p>Coba kata lain atau ubah kategori pilihanmu.</p><button className="z-button z-button-secondary" onClick={resetFilters}>Reset filter</button></div>:
    <div className="z-product-grid">{filtered.map(p=>{const r=productRating(orders,p.id);const flash=flashByProduct.get(p.id);return <article className="z-product" key={p.id}>
      <div className="z-product-media"><button className="z-product-image" aria-label={`Lihat ${p.name}`} onClick={()=>setSelected(p)}>{p.imageUrl?<img src={p.imageUrl} width="360" height="360" loading="lazy" alt={p.name}/>:<Package size={48}/>}</button>{p.discountPercent && <span className="z-discount">−{p.discountPercent}%</span>}{flash && <span className="z-flash-badge">FLASH SALE</span>}<button className="z-favorite" style={{width:44,height:44}} aria-label={`${favorites.includes(p.id)?'Hapus':'Simpan'} ${p.name} ${favorites.includes(p.id)?'dari':'ke'} favorit`} aria-pressed={favorites.includes(p.id)} onClick={()=>onToggleFavorite(p.id)}><Heart size={17} fill={favorites.includes(p.id)?'currentColor':'none'}/></button></div>
      <div className="z-product-info"><button className="z-seller z-seller-link" onClick={()=>onOpenStore(p.sellerId)} title={`Lihat toko ${p.sellerName}`}>{p.sellerName}</button><button className="z-product-title" onClick={()=>setSelected(p)}>{p.name}</button><div className="z-price"><strong>{formatRupiah(p.price)}</strong>{p.originalPrice&&<del>{formatRupiah(p.originalPrice)}</del>}</div>
      {(p.originalPrice&&p.originalPrice>p.price)||p.freeShipping||showCashbackTag(p)?<div className="z-card-tags">{p.originalPrice&&p.originalPrice>p.price&&<span className="z-save-tag">Hemat {formatRupiah(p.originalPrice-p.price)}</span>}{p.freeShipping&&<span className="z-ship-tag"><Truck size={12}/> Gratis ongkir</span>}{showCashbackTag(p)&&<span className="z-save-tag">{p.cashbackTag}</span>}</div>:null}
      <div className="z-ship-info"><Truck size={12}/><span>Ongkir mulai {formatRupiah(SHIPPING_FEES.reguler)} • Reguler 2-3 hari</span><span className="z-ship-free">Gratis ongkir min. belanja {formatRupiah(FREE_SHIPPING_MIN)}/toko</span></div>
      {r.count>0?<div className="z-rating"><Star size={13}/>{r.avg!.toFixed(1)}<span>· {p.salesCount.toLocaleString('id-ID')} terjual · {r.count} ulasan</span></div>:<div className="z-rating"><span>Belum ada ulasan</span></div>}<div className="z-product-bottom"><span>{p.city}</span>{(cartQuantities[p.id]||0)>0&&onUpdateCartQuantity?<span className="z-qty-stepper"><button aria-label={`Kurangi jumlah ${p.name} di keranjang`} onClick={()=>onUpdateCartQuantity(p.id,(cartQuantities[p.id]||0)-1)}><Minus size={15}/></button><span aria-live="polite">{cartQuantities[p.id]}</span><button disabled={cartQuantities[p.id]>=p.stock} aria-label={`Tambah jumlah ${p.name} di keranjang`} onClick={()=>onUpdateCartQuantity(p.id,(cartQuantities[p.id]||0)+1)}><Plus size={15}/></button></span>:<button disabled={p.stock===0} aria-label={`Tambah ${p.name} ke keranjang`} className="z-add-text" onClick={()=>{onAddToCart(p);setAdded(p.id);}}>{added===p.id?<><Check size={16}/> Ditambahkan</>:<><Plus size={16}/> Keranjang</>}</button>}</div></div>
    </article>;})}</div>}
    <span role="status" className="z-sr">{added ? 'Produk ditambahkan ke keranjang.' : ''}</span>
    <ProductDetailModal key={selected?.id||'empty'} product={selected} isOpen={!!selected} onClose={()=>setSelected(null)} onAddToCart={onAddToCart} onDirectBuy={(p,q,v)=>{setSelected(null);onDirectBuy?.(p,q,v);}} orders={orders} favorites={favorites} onToggleFavorite={onToggleFavorite} onOpenStore={(sellerId)=>{setSelected(null);onOpenStore(sellerId);}} currentUser={currentUser} onReplyReview={onReplyReview} products={products}/>
  </section>;
}
