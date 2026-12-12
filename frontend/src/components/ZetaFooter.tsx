import React from 'react';
import {ArrowUpRight} from 'lucide-react';
import type {ServiceModule} from '../types';
export function ZetaFooter({onModuleChange}:{onModuleChange:(m:ServiceModule)=>void}){
  return <footer className="z-footer"><div className="z-container z-footer-main"><div><span className="z-wordmark z-footer-brand"><img src="/images/zeta-logo.png" alt="Zeta" className="zeta-brand-logo" /><span className="zeta-brand-name" aria-hidden="true">eta</span></span><p>Teman untuk semua<br/>rencana harianmu.</p></div><div className="z-footer-links"><span>Layanan Zeta</span>{([['market','Belanja'],['food','Makanan'],['transport','Transportasi']] as [ServiceModule,string][]).map(([id,label])=><button key={id} className="min-h-[44px]" onClick={()=>{onModuleChange(id);window.scrollTo({top:0,behavior:'instant'});}}>{label}<ArrowUpRight size={15}/></button>)}</div><div className="z-footer-note"><span>Tentang Zeta</span><p>Belanja, pesan makanan, dan kirim barang · semua dalam satu aplikasi.</p></div></div><div className="z-container z-footer-bottom"><span>© {new Date().getFullYear()} Zeta</span><span>Dibuat untuk keseharian.</span></div></footer>;
}
