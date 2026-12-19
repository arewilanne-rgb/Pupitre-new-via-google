from pathlib import Path
from zipfile import ZipFile
import sys
dest=Path(__file__).resolve().parents[1]/'app/src/main/assets/www/samples'
prefix='assets/www/samples/'
with ZipFile(sys.argv[1]) as apk:
    samples=[p for p in apk.namelist() if p.startswith(prefix) and not p.endswith('/')]
    if len(samples)!=2863:raise SystemExit('APK complet 3.32.3, 4.0.0 ou 4.5.0 requis')
    for p in samples:
        path=(dest/p[len(prefix):]).resolve()
        if dest not in path.parents:raise ValueError(p)
        path.parent.mkdir(parents=True,exist_ok=True)
        data=apk.read(p)
        if path.exists() and path.read_bytes()!=data:raise FileExistsError(path)
        if not path.exists():path.write_bytes(data)
print(len(samples),'fichiers vérifiés')
