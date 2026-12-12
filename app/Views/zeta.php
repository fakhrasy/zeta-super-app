<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Zeta | Belanja dan kebutuhan harian</title>
<meta name="description" content="Belanja, makanan, perjalanan, dan kirim barang dalam satu pengalaman Zeta.">
<meta property="og:title" content="Zeta | Belanja dan kebutuhan harian">
<meta property="og:description" content="Belanja, makanan, perjalanan, dan kirim barang dalam satu pengalaman Zeta.">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0E6B4F">
<link rel="icon" type="image/png" href="<?= base_url('images/favicon.png') ?>">
<?php $manifest=json_decode(file_get_contents(FCPATH.'build/.vite/manifest.json'),true); $entry=$manifest['index.html']; foreach($entry['css']??[] as $css): ?><link rel="stylesheet" href="<?= base_url('build/'.$css) ?>"><?php endforeach ?>
<style id="astryx-layer-slide-rules" {csp-style-nonce}></style>
<style {csp-style-nonce}>
.zeta-boot{min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:#FAF6EF;font-family:"Plus Jakarta Sans",system-ui,sans-serif;color:#1B2320;text-align:center;padding:24px}
.zeta-boot .zeta-boot-mark{width:72px;height:72px;background:transparent;display:flex;align-items:center;justify-content:center}
.zeta-boot .zeta-boot-mark img{width:72px;height:72px;object-fit:contain;display:block}
.zeta-boot h1{font-size:28px;margin:0;letter-spacing:2px}
.zeta-boot h1.zeta-boot-lockup{display:flex;align-items:baseline;gap:0;margin:0;line-height:1;font-size:5rem;font-weight:850;letter-spacing:-.01em;color:#0E6B4F}
.zeta-boot h1.zeta-boot-lockup img{width:72px;height:72px;object-fit:contain;display:block}
.zeta-boot h1.zeta-boot-lockup span{margin-left:-.5rem}
.zeta-boot p{margin:0;color:#5C6B62;font-size:15px}
.zeta-boot .zeta-boot-bar{width:180px;height:6px;border-radius:99px;background:#E7E0D2;overflow:hidden}
.zeta-boot .zeta-boot-bar i{display:block;height:100%;width:40%;border-radius:99px;background:#0E6B4F;animation:zeta-boot-slide 1.2s ease-in-out infinite}
@keyframes zeta-boot-slide{0%{transform:translateX(-100%)}100%{transform:translateX(450%)}}
@media (prefers-reduced-motion: reduce){.zeta-boot .zeta-boot-bar i{animation:none;width:100%}}
</style>
</head><body><div id="root"><div class="zeta-boot" role="status" aria-live="polite"><h1 class="zeta-boot-lockup"><img src="<?= base_url('images/zeta-logo.png') ?>" alt="Zeta"><span aria-hidden="true">eta</span></h1><div class="zeta-boot-bar"><i></i></div><p>Memuat Zeta&hellip;</p></div></div><script type="module" src="<?= base_url('build/'.$entry['file']) ?>"></script></body></html>
