"""Static post-build check of bridge names, native symbols and embedded banks."""
import re,sys,zipfile
from pathlib import Path
src=Path(__file__).resolve().parents[1]/'app/src/main'
java=(src/'java/fr/pupitre/atelier/NativeEngine.java').read_text(encoding='utf-8')
required=re.findall(r'@(?:android\.webkit\.)?JavascriptInterface\s+public\s+\w+\s+(\w+)\(',java)
with zipfile.ZipFile(sys.argv[1]) as apk:
 dex=b''.join(apk.read(x) for x in apk.namelist() if re.fullmatch(r'classes\d*\.dex',x))
 so=apk.read('lib/arm64-v8a/libpupitre_audio.so')
 missing=[k for k in required if k.encode()+b'\0' not in dex]
 absent=[k for k in re.findall(r'native [\w\[\]]+ (\w+)\(',java) if b'Java_fr_pupitre_atelier_NativeEngine_'+k.encode()+b'\0' not in so]
 banks=sum(x.startswith('assets/www/samples/') for x in apk.namelist())
 print('DEX',missing,'JNI',absent,'samples',banks)
 if missing or absent or banks<2863:sys.exit(1)
 for path in (src/'assets/www/js').rglob('*.js'):
  if path.read_bytes()!=apk.read(path.relative_to(src).as_posix()):sys.exit('JS différent '+str(path))
