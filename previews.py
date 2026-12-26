"""Generate optional local posters. No MP4 is stored in the repository."""
import json, tempfile, subprocess, shutil, concurrent.futures, re
from pathlib import Path
from urllib.parse import urlparse
root=Path(__file__).resolve().parent/'docs'
dest=root/'img'/'clips'
dest.mkdir(exist_ok=True)
def poster(c):
    u=urlparse(c['url'])
    if u.scheme!='https' or not re.fullmatch(r'cdn-highlights-\d+\.cybershoke\.net',u.netloc): return
    name=Path(u.path).stem
    if not re.fullmatch(r'[\w-]+',name): return
    target=dest/(name+'.webp')
    if target.exists(): return name
    with tempfile.TemporaryDirectory() as tmp:
        video=Path(tmp)/'video.mp4'
        try:
            subprocess.run(['curl','-fsS','--max-time','55','--max-filesize','100000000','-o',video,c['url']],check=True)
            out=Path(tmp)/'poster.webp'
            subprocess.run(['ffmpeg','-loglevel','error','-ss','2','-i',video,'-frames:v','1','-vf','scale=640:-2','-quality','77',out],check=True,timeout=30)
            if out.exists() and out.stat().st_size:
                shutil.copyfile(out,target)
                return name
        except (OSError,subprocess.SubprocessError) as e: print(name,e)
if __name__=='__main__':
    data=json.loads((root/'data/stats.json').read_text(encoding='utf8'))
    clips=[c for m in data['allMatches'] for c in m.get('clips',[])]
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        names=sorted(set(filter(None,pool.map(poster,clips))))
    (root/'posters.js').write_text('const posters=new Set('+json.dumps(names)+');\n',encoding='utf8')
    print(len(names),'posters')
