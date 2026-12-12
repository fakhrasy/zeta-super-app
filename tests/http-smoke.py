import urllib.request,urllib.error,json,http.cookiejar
base='http://127.0.0.1:8080/api/'
opener=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def request(path,body=None,token=None):
 req=urllib.request.Request(base+path,data=None if body is None else json.dumps(body).encode(),headers={'Content-Type':'application/json',**({'X-Zeta-CSRF':token} if token else {})})
 try:
  with opener.open(req) as res:return res.status,json.load(res)
 except urllib.error.HTTPError as e:return e.code,json.load(e)
n=0
def check(v,label):
 global n
 assert v,label
 n+=1;print('LULUS:',label)
_,boot=request('bootstrap');token=boot['csrf']
check(boot['user'] is None,'pengunjung belum punya sesi')
check(request('patch',{'changes':[]},token)[0]==401,'API tulis memerlukan login')
check(request('login',{'identifier':'fakhrirasyid@gmail.com','password':'CHANGE_ME_DEMO_PASSWORD'})[0]==403,'login tanpa CSRF ditolak')
check(request('login',{'identifier':'fakhrirasyid@gmail.com','password':'salah'},token)[0]==401,'password salah ditolak')
check(request('login',{'identifier':'fakhrirasyid@gmail.com','password':'CHANGE_ME_DEMO_PASSWORD'},token)[1]['success'],'login valid berhasil')
_,boot=request('bootstrap');token=boot['csrf'];check(boot['user']['id']=='user-buyer-1','sesi disimpan server')
check(not any('password' in a or 'password_hash' in a for a in boot['accounts']),'password/hash tidak dikirim ke browser')
check(request('register',{'role':'admin'},token)[0]==422,'pendaftaran Super Admin publik ditolak')
check(request('account',{'id':'user-admin-1','updates':{'name':'Tidak Sah'}},token)[0]==403,'edit akun orang lain ditolak')
check(request('account',{'id':'user-buyer-1','updates':{'password':'new-password','currentPassword':'salah'}},token)[0]==422,'perubahan password memerlukan password lama')
check(request('logout',{},token)[1]['success'] and request('bootstrap')[1]['user'] is None,'logout menghapus sesi server')
print(n,'pemeriksaan HTTP lulus')
