@echo off
setlocal
cd /d "%~dp0"
where php >nul 2>nul
if errorlevel 1 set "PATH=C:\xampp\php;%PATH%"
if not exist vendor\autoload.php (
 echo Dependensi CI4 belum ada. Jalankan composer install dahulu.
 pause
 exit /b 1
)
if not exist .env copy .env.example .env >nul
php spark zeta:install
if errorlevel 1 (
 pause
 exit /b 1
)
echo Buka http://127.0.0.1:8080 di browser. Tutup terminal dengan Ctrl+C untuk berhenti.
php spark serve --host 127.0.0.1 --port 8080
pause
