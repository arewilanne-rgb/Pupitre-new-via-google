#!/usr/bin/env python3
import argparse
import os
import re
import shutil
import struct
import subprocess
import tempfile
import zipfile
from pathlib import Path

PREFIX = 'assets/www/samples/'
PAT = [
    ("const entryFor=path=>{if(entries.has(path))return entries.get(path);const e=lower.get(path.toLowerCase());if(!e)throw Error('Decent Sampler : '+(lower.has(path.toLowerCase())?'chemin ambigu ':'échantillon introuvable ')+path);return e;};",
     "// 3.31.1 : preset dont les chemins (« samples/x.wav ») ne correspondent pas au rangement réel de l'archive (fichiers à la racine du bundle) : repli sur le nom de fichier seul, s'il est unique\n const byBase=new Map();if(entries)for(const [path,e]of entries){const b=path.toLowerCase().split('/').at(-1);byBase.set(b,byBase.has(b)?null:e);}\n const entryFor=path=>{if(entries.has(path))return entries.get(path);const k=path.toLowerCase();if(lower.has(k)){const e=lower.get(k);if(!e)throw Error('Decent Sampler : chemin ambigu '+path);return e;}const b=byBase.get(k.split('/').at(-1));if(b)return b;throw Error('Decent Sampler : '+(byBase.has(k.split('/').at(-1))?'nom de fichier ambigu ':'échantillon introuvable ')+path);};"),
    ('for(let k=regions.length-1;k>=0;k--)if(optionalMissing.has(regions[k]))regions.splice(k,1);}',
     "for(let k=regions.length-1;k>=0;k--)if(optionalMissing.has(regions[k]))regions.splice(k,1);if(!regions.length)throw Error('Decent Sampler : aucun des sons de « '+preset.name.split('/').at(-1)+' » n’est dans l’archive');}")
]


def bump_version_code(data):
    b = bytearray(data)
    strings = []
    at = 8
    ok = False
    code = None
    while at < len(b):
        typ, hs, size = struct.unpack_from('<HHI', b, at)
        if typ == 1:
            count, styles, flags, start = struct.unpack_from('<IIII', b, at + 8)
            utf8 = bool(flags & 256)
            for i in range(count):
                p = at + start + struct.unpack_from('<I', b, at + hs + i * 4)[0]
                if utf8:
                    n = b[p]
                    p += 1 if n < 128 else 2
                    n = b[p]
                    p += 1 if n < 128 else 2
                    strings.append(bytes(b[p:p + n]).decode('utf-8'))
                else:
                    n = struct.unpack_from('<H', b, p)[0]
                    p += 2
                    strings.append(bytes(b[p:p + n * 2]).decode('utf-16le'))
        elif typ == 0x102:
            tag = struct.unpack_from('<I', b, at + 20)[0]
            if strings[tag] == 'manifest':
                astart, asize, count = struct.unpack_from('<HHH', b, at + 24)
                for i in range(count):
                    a = at + 16 + astart + i * asize
                    idx = struct.unpack_from('<I', b, a + 4)[0]
                    if strings[idx] == 'versionCode':
                        old = struct.unpack_from('<I', b, a + 16)[0]
                        if code is None:
                            code = old + 1
                        print('versionCode', old, '->', code)
                        struct.pack_into('<I', b, a + 16, code)
                        ok = True
        at += size
    if not ok:
        raise ValueError('versionCode introuvable')
    return bytes(b), code


def add(dst, name, body, stored):
    info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
    info.compress_type = zipfile.ZIP_STORED if stored else zipfile.ZIP_DEFLATED
    info.external_attr = 0o644 << 16
    if stored:
        align = 16384 if name.endswith('.so') else 4
        start = dst.fp.tell() + 30 + len(name.encode())
        info.extra = b'\0' * ((-start) % align)
    dst.writestr(info, body)


def fusion(leger, complet, sortie):
    with zipfile.ZipFile(leger) as a0:
        manifest, code = bump_version_code(a0.read('AndroidManifest.xml'))
    n1 = n2 = 0
    with zipfile.ZipFile(leger) as a, zipfile.ZipFile(complet) as b, zipfile.ZipFile(sortie, 'w') as d:
        for i in a.infolist():
            n = i.filename
            if n.startswith('META-INF/') or n.endswith('/') or n.startswith(PREFIX):
                continue
            body = a.read(n)
            if n == 'AndroidManifest.xml':
                body = manifest
            if n == 'assets/www/js/version.js':
                body = re.sub(rb'APP_VERSION_CODE = \d+', b'APP_VERSION_CODE = %d' % code, body)
            if n == 'assets/www/js/decent-staged.js':
                t = body.decode('utf-8')
                if 'byBase' not in t:
                    for old, new in PAT:
                        if t.count(old) != 1:
                            raise ValueError('motif introuvable (version differente ?)')
                        t = t.replace(old, new)
                    print('correctif import Decent applique')
                body = t.encode('utf-8')
            add(d, n, body, i.compress_type == zipfile.ZIP_STORED)
            n1 += 1
        for i in b.infolist():
            n = i.filename
            if not n.startswith(PREFIX) or n.endswith('/'):
                continue
            add(d, n, b.read(n), i.compress_type == zipfile.ZIP_STORED)
            n2 += 1
    return n1, n2, code


def version_key(path):
    return tuple(int(x) for x in re.findall(r'\d+', path.parent.name))


def find_apksigner(explicit):
    if explicit:
        return str(Path(explicit).resolve())
    found = shutil.which('apksigner')
    if found:
        return found
    home = os.environ.get('ANDROID_HOME') or os.environ.get('ANDROID_SDK_ROOT')
    if home:
        candidates = list(Path(home, 'build-tools').glob('*/apksigner'))
        if candidates:
            return str(max(candidates, key=version_key))
    raise SystemExit('apksigner introuvable : indiquez son chemin avec --apksigner')


def main():
    parser = argparse.ArgumentParser(description='Fusionne une APK légère avec les sons d’une APK complète, puis signe le résultat avec apksigner.')
    parser.add_argument('--leger', required=True, help='APK légère non signée')
    parser.add_argument('--complet', required=True, help='APK complète contenant les sons')
    parser.add_argument('--ks', required=True, help='Fichier keystore local')
    parser.add_argument('--alias', default='cinematic', help='Alias de la clé, cinematic par défaut')
    parser.add_argument('--sortie', required=True, help='APK signée finale')
    parser.add_argument('--apksigner', help='Chemin vers apksigner')
    args = parser.parse_args()
    leger = Path(args.leger).resolve()
    complet = Path(args.complet).resolve()
    keystore = Path(args.ks).resolve()
    sortie = Path(args.sortie).resolve()
    for path in (leger, complet, keystore):
        if not path.is_file():
            raise SystemExit(f'Fichier introuvable : {path}')
    if sortie in (leger, complet, keystore):
        raise SystemExit('La sortie doit être différente des fichiers d’entrée.')
    sortie.parent.mkdir(parents=True, exist_ok=True)
    apksigner = find_apksigner(args.apksigner)
    with tempfile.NamedTemporaryFile(prefix='pupitre-fusion-', suffix='.apk', dir=sortie.parent, delete=False) as handle:
        unsigned = Path(handle.name)
    signed_tmp = sortie.with_name(sortie.name + '.tmp')
    try:
        n1, n2, code = fusion(leger, complet, unsigned)
        print('repris du léger :', n1, '| sons repris du complet :', n2, '| versionCode :', code)
        if signed_tmp.exists():
            signed_tmp.unlink()
        subprocess.run([
            apksigner, 'sign',
            '--ks', str(keystore),
            '--ks-key-alias', args.alias,
            '--v2-signing-enabled', 'true',
            '--v3-signing-enabled', 'true',
            '--out', str(signed_tmp),
            str(unsigned)
        ], check=True)
        subprocess.run([apksigner, 'verify', '--verbose', '--print-certs', str(signed_tmp)], check=True)
        signed_tmp.replace(sortie)
    finally:
        unsigned.unlink(missing_ok=True)
        signed_tmp.unlink(missing_ok=True)
    print('APK signée :', sortie)


if __name__ == '__main__':
    main()
