# Optimiza fotos y videos: orienta, redimensiona, quita TODOS los metadatos (EXIF/GPS).
import os, re, json, subprocess, sys, datetime, time
T0=time.time(); BUDGET=float(os.environ.get('BUDGET','150')); pending=0
from PIL import Image, ImageOps
import pillow_heif; pillow_heif.register_heif_opener()
SRC=sys.argv[1]; OUT=sys.argv[2]
os.makedirs(OUT,exist_ok=True)
IMG=('.jpg','.jpeg','.png','.heic','.webp'); VID=('.mp4','.mov','.m4v')
files=sorted(f for f in os.listdir(SRC) if os.path.isfile(os.path.join(SRC,f)) and os.path.splitext(f)[1].lower() in IMG+VID)
by_stem={}
for f in files: by_stem.setdefault(os.path.splitext(f)[0],[]).append(f)

def photo_date(p,f):
    try:
        ex=Image.open(p).getexif(); dt=ex.get_ifd(0x8769).get(36867) or ex.get(306)
        if dt: return datetime.datetime.strptime(str(dt)[:19],'%Y:%m:%d %H:%M:%S').strftime('%Y-%m-%d')
    except Exception: pass
    return name_date(f)
def name_date(f):
    m=re.search(r'(20\d{2})(\d{2})(\d{2})',f)
    if m: return f'{m[1]}-{m[2]}-{m[3]}'
    return None
def vid_date(p,f):
    d=name_date(f)
    if d: return d
    if f.upper().startswith('GX'):  # GoPro: la fecha real quedó en la fecha del archivo
        return datetime.datetime.fromtimestamp(os.path.getmtime(p)).strftime('%Y-%m-%d')
    r=subprocess.run(['ffprobe','-v','error','-show_entries','format_tags=creation_time','-of','default=nw=1:nk=1',p],capture_output=True,text=True)
    s=r.stdout.strip()
    return s[:10] if s and not s.startswith('2026-12') else None

def save_img(im,path,maxside,q):
    im=im.copy(); im.thumbnail((maxside,maxside),Image.LANCZOS)
    im.save(path,'JPEG',quality=q,optimize=True,progressive=True)  # sin exif=> metadatos eliminados
    return im.size

def ffmpeg(args):
    r=subprocess.run(['ffmpeg','-v','error','-y']+args,capture_output=True,text=True)
    if r.returncode: raise RuntimeError(r.stderr)

items=[]
for stem,fs in by_stem.items():
    img=next((f for f in fs if os.path.splitext(f)[1].lower() in IMG),None)
    vid=next((f for f in fs if os.path.splitext(f)[1].lower() in VID),None)
    key=re.sub(r'[^A-Za-z0-9_-]','_',stem)
    it={'key':key}
    cache=f'{OUT}/{key}.json'
    if os.path.exists(cache):
        items.append(json.load(open(cache))); continue
    if time.time()-T0>BUDGET: pending+=1; continue
    if img:
        p=os.path.join(SRC,img)
        im=ImageOps.exif_transpose(Image.open(p)).convert('RGB')
        w,h=save_img(im,f'{OUT}/{key}_full.jpg',2000,82)
        save_img(im,f'{OUT}/{key}_thumb.jpg',560,78)
        it.update(type='photo',w=w,h=h,date=photo_date(p,img),full=f'{key}_full.jpg',thumb=f'{key}_thumb.jpg')
        if vid:  # Live Photo
            ffmpeg(['-i',os.path.join(SRC,vid),'-an','-vf',"scale='min(1000,iw)':-2",'-c:v','libx264','-preset','veryfast','-crf','27','-pix_fmt','yuv420p','-movflags','+faststart','-map_metadata','-1','-map_chapters','-1',f'{OUT}/{key}_live.mp4'])
            it.update(type='live',live=f'{key}_live.mp4')
    elif vid:
        p=os.path.join(SRC,vid)
        ffmpeg(['-i',p,'-vf',"scale=-2:'min(720,ih)'",'-c:v','libx264','-preset','veryfast','-crf','26','-pix_fmt','yuv420p','-c:a','aac','-b:a','96k','-movflags','+faststart','-map_metadata','-1','-map_chapters','-1','-dn','-sn',f'{OUT}/{key}_video.mp4'])
        ffmpeg(['-ss','1.5','-i',f'{OUT}/{key}_video.mp4','-frames:v','1','-q:v','4',f'{OUT}/{key}_poster.jpg'])
        im=Image.open(f'{OUT}/{key}_poster.jpg').convert('RGB'); w,h=im.size
        save_img(im,f'{OUT}/{key}_thumb.jpg',560,78)
        dur=float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',f'{OUT}/{key}_video.mp4'],capture_output=True,text=True).stdout or 0)
        it.update(type='video',w=w,h=h,date=vid_date(p,vid),video=f'{key}_video.mp4',poster=f'{key}_poster.jpg',thumb=f'{key}_thumb.jpg',dur=round(dur,1))
    json.dump(it,open(cache,'w')); items.append(it); print(it['type'],key,it.get('date'),flush=True)
json.dump(items,open(f'{OUT}/items.json','w'),indent=1)
print('total',len(items),'pending',pending)
