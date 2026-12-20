import pathlib,zipfile,sys,time
root=pathlib.Path(sys.argv[1]).resolve()
for name in ['ShinyPoke','ShinyPoke-Test']:
 folder=root/name
 if not folder.is_dir():continue
 target=root/(name+'-Windows-x64.zip')
 with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED,6) as z:
  for p in folder.rglob('*'):
   if p.is_file():z.write(p,p.relative_to(root))
  z.writestr('运行说明.txt','请完整解压后运行 '+name+'/'+name+'.exe。保留所有文件。游戏资源已归入 app.asar，启动时直接读取。')
 with zipfile.ZipFile(target) as z:
  assert z.testzip() is None
  print(target,len(z.namelist()),target.stat().st_size,flush=True)
