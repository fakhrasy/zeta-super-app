<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tidak punya akses | Zeta</title>
<meta name="theme-color" content="#0E6B4F">
<link rel="icon" type="image/png" href="<?= base_url('images/favicon.png') ?>">
<style {csp-style-nonce}>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#FAF6EF;font-family:"Plus Jakarta Sans",system-ui,sans-serif;color:#0F172A;padding:24px;box-sizing:border-box}
.card{background:#FFFFFF;border:1px solid #E5E7EB;border-radius:12px;max-width:440px;width:100%;padding:32px 28px;text-align:center;box-shadow:0 2px 12px rgba(0,0,0,.06)}
.card img{width:64px;height:64px;object-fit:contain}
.card h1{font-size:22px;margin:16px 0 8px;color:#0F172A}
.card p{margin:8px 0;color:#6B7280;font-size:15px;line-height:1.6}
.card p strong{color:#1A1A1A}
.card .need{display:inline-block;margin-top:8px;background:#FAF6EF;border:1px solid #E5E7EB;border-radius:99px;padding:6px 14px;font-size:13px;color:#0E6B4F}
.card a.btn{display:inline-block;margin-top:20px;background:#0E6B4F;color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 24px;border-radius:12px}
.card a.btn:hover{background:#C2410C}
.card .foot{margin-top:16px;font-size:13px}
.card .foot a{color:#0E6B4F}
</style>
</head><body><div class="card">
<img src="<?= base_url('images/zeta-logo.png') ?>" alt="Zeta">
<h1>Tidak punya akses</h1>
<p>Dashboard <strong><?= esc($need ?? 'ini') ?></strong> hanya untuk akun dengan peran tersebut.</p>
<p>Akun Anda saat ini (<strong><?= esc($have ?? '') ?></strong>) tidak memiliki peran itu. Masuk dengan akun yang benar untuk membuka dashboard ini.</p>
<span class="need">Peran yang dibutuhkan: <?= esc($need ?? '') ?></span><br>
<a class="btn" href="<?= base_url('/') ?>">Kembali ke Zeta</a>
<p class="foot">Bukan akun Anda? <a href="<?= base_url('/') ?>">Buka halaman utama</a> lalu keluar dan masuk lagi.</p>
</div></body></html>
