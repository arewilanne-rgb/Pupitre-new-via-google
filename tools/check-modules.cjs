const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const cache=new Map();
function read(file){
 if(!cache.has(file))cache.set(file,new vm.SourceTextModule(fs.readFileSync(file,'utf8'),{identifier:file}));
 return cache.get(file);
}
function visit(dir){
 for(const f of fs.readdirSync(dir,{withFileTypes:true})){
  const file=path.join(dir,f.name);
  if(f.isDirectory())visit(file);
  else if(file.endsWith('.js'))read(file);
 }
}
(async()=>{
 visit(path.resolve(__dirname,'../app/src/main/assets/www/js'));
 for(const m of cache.values())if(m.status==='unlinked')await m.link((spec,from)=>read(path.resolve(path.dirname(from.identifier),spec)));
 console.log(cache.size+' modules linked');
})().catch(e=>{console.error(e);process.exitCode=1;});
