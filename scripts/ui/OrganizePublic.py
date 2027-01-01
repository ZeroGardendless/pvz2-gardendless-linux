"""Keep maintained UI source named; preserve Cocos' manifest-owned asset tree."""
from pathlib import Path
import shutil,re,os,zipfile
root=Path('public')
moves={'game-platform.js':'desktop/Platform.js','game-github-window.js':'desktop/GitHubLevels.js','game-http.js':'desktop/Http.js','game-keybinds.js':'desktop/KeyBindings.js','game-keybind-window.html':'desktop/views/KeyBindings.html','game-music-packs.js':'desktop/MusicPacks.js','application.js':'engine/Application.js','index.js':'engine/Startup.js','style.css':'engine/Game.css'}
old={name:(root/name).read_text()for name in moves if(root/name).exists()}
for name,text in old.items():
 target=root/moves[name];target.parent.mkdir(parents=True,exist_ok=True)
 if name.endswith('.js'):
  # Only module-relative imports and import.meta resource URLs change base here.
  def specifier(match):
   prefix,quote,value=match.group(1),match.group(2),match.group(3)
   if not value.startswith('.'):return match.group(0)
   original=(Path(name).parent/value).as_posix();original=os.path.normpath(original)
   destination=moves.get(original,original)
   relative=os.path.relpath(destination,Path(moves[name]).parent).replace(os.sep,'/')
   if not relative.startswith('.'):relative='./'+relative
   return prefix+quote+relative+quote
  text=re.sub(r'((?:from\s+|import\s*\(\s*|import\s+))([\'\"])([^\'\"]+)\2',specifier,text)
  text=text.replace("new URL('./game-keybind-window.html', import.meta.url)","new URL('./views/KeyBindings.html', import.meta.url)")
  text=text.replace("new URL('./desktop/Dialogs.css',import.meta.url)","new URL('./Dialogs.css',import.meta.url)")
  if name=='index.js':text=text.replace('./application.js','./Application.js')
 if name=='game-keybind-window.html':text=text.replace('href="game-window-layout.css"','href="../Menus.css"')
 target.write_text(text);(root/name).unlink()
# Imports elsewhere in maintained modules and test tools name the new public path.
for base in [root/'gpnext',root/'launcher',root/'desktop',Path('scripts')]:
 for p in base.rglob('*'):
  if p.suffix not in ['.js','.mjs','.py','.html']:continue
  if p==Path(__file__):continue
  text=p.read_text();before=text
  for name,target in moves.items():
   text=text.replace('public/'+name,'public/'+target)
   if p.is_relative_to(root):
    parent=p.parent.relative_to(root)
    old_relative=os.path.relpath(name,parent).replace(os.sep,'/')
    new_relative=os.path.relpath(target,parent).replace(os.sep,'/')
    if not old_relative.startswith('.'):old_relative='./'+old_relative
    if not new_relative.startswith('.'):new_relative='./'+new_relative
    text=text.replace('"'+old_relative+'"','"'+new_relative+'"').replace("'"+old_relative+"'","'"+new_relative+"'")
  if text!=before:p.write_text(text)
p=root/'index.html';s=p.read_text().replace('href="style.css"','href="engine/Game.css"');p.write_text(s)
# Font filenames are stable and carry their upstream license; native JSON assets
# remain at their exact manifest paths under assets/{main,resources,internal}.
fonts={'InterVariable-DiVDrmQJ.woff2':'Interface.woff2','NotoSansSC-Variable-CBa3W2S6.woff2':'CJK.woff2'}
(root/'ui/fonts').mkdir(parents=True,exist_ok=True)
for name,target in fonts.items():
 if(root/'assets'/name).exists():shutil.copy2(root/'assets'/name,root/'ui/fonts'/target)
 for p in (root/'gpnext').rglob('*.js'):
  s=p.read_text();new=s.replace('/assets/'+name,'/ui/fonts/'+target)
  if new!=s:p.write_text(new)
obsolete=[p for p in(root/'assets').iterdir()if p.is_file()]
obsolete += [root/name for name in ['account.html','cloud.html','pvp-auth.html','pvp-logs.html','pvp-street.html','pvp-leaderboard.html','game-window-layout.css']if(root/name).exists()]
if obsolete:
 backup=Path('exports/public-cleanup-20261210.zip');backup.parent.mkdir(exist_ok=True)
 # Never replace the first backup on a second pass.
 if backup.exists():raise RuntimeError('Cleanup backup already exists; inspect unexpected remaining files')
 with zipfile.ZipFile(backup,'w',zipfile.ZIP_DEFLATED)as archive:
  for p in obsolete:archive.write(p,p.relative_to(root))
 for p in obsolete:p.unlink()
 print('Archived and removed',len(obsolete),'unused remake files')
