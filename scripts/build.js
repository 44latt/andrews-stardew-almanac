const fs=require('fs');
const path=require('path');

const root=process.cwd();
const dist=path.join(root,'dist');
const client=path.join(dist,'client');
const server=path.join(dist,'server');
const files=['index.html','styles.css','app.js','reference-data.js','data-enhancements.js','gift-tastes.js','save-import.js','site.js','manifest.webmanifest','service-worker.js'];

fs.rmSync(dist,{recursive:true,force:true});
fs.mkdirSync(client,{recursive:true});
fs.mkdirSync(server,{recursive:true});
files.forEach(file=>fs.copyFileSync(path.join(root,file),path.join(client,file)));
fs.cpSync(path.join(root,'brand'),path.join(client,'brand'),{recursive:true});
fs.copyFileSync(path.join(root,'worker.js'),path.join(server,'index.js'));
if(fs.existsSync(path.join(root,'.openai','hosting.json'))){
  fs.mkdirSync(path.join(dist,'.openai'),{recursive:true});
  fs.copyFileSync(path.join(root,'.openai','hosting.json'),path.join(dist,'.openai','hosting.json'));
}
console.log(`Built ${files.length} application files plus brand assets.`);
