const fs=require('fs');
const path=require('path');
const vm=require('vm');

const context={};
vm.createContext(context);
['app.js','reference-data.js','data-enhancements.js','gift-tastes.js'].forEach(file=>vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file}));
vm.runInContext('this.almanacData=data',context);
const data=context.almanacData;
const failures=[];
const assert=(condition,message)=>{if(!condition)failures.push(message)};
const names=items=>items.map(item=>typeof item==='string'?item:item.name);
const duplicateNames=items=>{const seen=new Set(),duplicates=new Set();names(items).forEach(name=>seen.has(name)?duplicates.add(name):seen.add(name));return[...duplicates]};

assert(data.meta.gameVersion==='1.6.15','Exact game baseline must be 1.6.15');
assert(data.villagers.length===46,`Expected 46 characters; found ${data.villagers.length}`);
const giftableVillagers=data.villagers.filter(villager=>villager.giftable!==false);
assert(giftableVillagers.length===34,`Expected 34 giftable characters; found ${giftableVillagers.length}`);
assert(Object.keys(data.giftTastes||{}).length===34,`Expected 34 complete gift-taste records; found ${Object.keys(data.giftTastes||{}).length}`);
assert(data.universalGiftTastes?.loves?.length>0,'Universal loves are missing');
assert(data.universalGiftTastes?.likes?.length>0,'Universal likes are missing');
assert(![...data.universalGiftTastes.loves,...data.universalGiftTastes.likes].some(item=>item.startsWith('Unresolved gift ')),'Universal gift tastes contain unresolved tokens');
giftableVillagers.forEach(villager=>{
  assert(villager.giftTasteComplete,`${villager.name} is missing the comprehensive gift-taste marker`);
  assert(villager.loves.length>0,`${villager.name} has no personal loves`);
  assert(villager.likes.length>0,`${villager.name} has no personal likes`);
  assert(![...villager.loves,...villager.likes,...villager.giftExclusions].some(item=>item.startsWith('Unresolved gift ')),`${villager.name} has unresolved gift tokens`);
});
assert(data.fish.length===72,`Expected 72 fish collection entries; found ${data.fish.length}`);
assert(data.bundleSets.standard.filter(bundle=>bundle.room!=='Abandoned JojaMart').length===30,'Expected 30 standard Community Center bundles');
assert(data.bundleSets.standard.length===31,'Expected 30 Community Center bundles plus The Missing Bundle');
assert(data.bundleSets.remixed.length===48,`Expected 48 remixed pool options; found ${data.bundleSets.remixed.length}`);
assert(data.collections.letters.length>=150,`Letter archive unexpectedly small: ${data.collections.letters.length}`);

[['villagers',data.villagers],['fish',data.fish],...Object.entries(data.collections)].forEach(([label,items])=>{
  const duplicates=duplicateNames(items);assert(!duplicates.length,`${label} contains duplicates: ${duplicates.join(', ')}`);
});

[...data.bundleSets.standard,...data.bundleSets.remixed].forEach(bundle=>{
  assert(Number.isInteger(bundle.required)&&bundle.required>0&&bundle.required<=bundle.items.length,`${bundle.name} has invalid required count`);
});
data.fish.forEach(fish=>{
  assert(Array.isArray(fish.conditions)&&fish.conditions.length>0,`${fish.name} has no catch conditions`);
  fish.conditions.forEach(condition=>{
    assert(Array.isArray(condition.seasons)&&condition.seasons.length>0,`${fish.name} has an invalid season condition`);
    assert(condition.time&&condition.weather&&condition.location&&condition.region,`${fish.name} has an incomplete catch condition`);
  });
});
Object.entries(data.calendar).forEach(([season,days])=>Object.keys(days).forEach(day=>assert(Number(day)>=1&&Number(day)<=28,`${season} has invalid day ${day}`)));
Object.entries(data.crops).forEach(([season,crops])=>crops.forEach(crop=>{
  assert(crop.name&&crop.grow>0&&crop.sell>=0&&crop.seed>=0&&crop.yield>0,`${season} crop ${crop.name||'unknown'} has invalid numeric data`);
}));

const expectedCollections={shipped:154,collectionFish:72,artifacts:42,minerals:53,cooking:81,stardrops:7,achievements:49,secretNotes:27,journalScraps:11};
Object.entries(expectedCollections).forEach(([key,count])=>assert(data.collections[key].length===count,`${key}: expected ${count}, found ${data.collections[key].length}`));

const normalize=value=>String(value||'').normalize('NFKD').replace(/[’‘]/g,"'").replace(/\s*\(any\)\s*/gi,'').trim().toLowerCase();
const objectNames=new Set(Object.values(data.saveMaps.objectIdToName).map(normalize));
const mappedTargets=['shipped','collectionFish','artifacts','minerals'].flatMap(group=>names(data.collections[group])).filter(name=>objectNames.has(normalize(name)));
const totalTargets=['shipped','collectionFish','artifacts','minerals'].reduce((sum,group)=>sum+data.collections[group].length,0);
assert(mappedTargets.length/totalTargets>.88,`Save import object-name coverage is too low: ${mappedTargets.length}/${totalTargets}`);
assert(Object.keys(data.saveMaps.achievementIds).length===39,'Save importer must use the 39 in-game achievement IDs, not sequential checklist positions');
assert(data.saveMaps.achievementIds['9']==='Beloved Farmer'&&data.saveMaps.achievementIds['44']==='Perfection','Achievement ID map does not match Data/Achievements');

const html=fs.readFileSync('index.html','utf8');
const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(match=>match[1]);
const idDuplicates=ids.filter((id,index)=>ids.indexOf(id)!==index);
assert(!idDuplicates.length,`HTML contains duplicate IDs: ${[...new Set(idDuplicates)].join(', ')}`);
['profileSelect','openGlobalSearch','openSettings','pinnedGoals','globalSearchDialog','globalSearchInput','globalSearchResults','settingsDialog','resetProgress','updateNotice','refreshApp'].forEach(id=>assert(ids.includes(id),`Required product control is missing: ${id}`));
['reference-data.js','data-enhancements.js','gift-tastes.js','save-import.js','site.js','manifest.webmanifest'].forEach(file=>assert(html.includes(file),`index.html does not load ${file}`));
const localReferences=[...html.matchAll(/(?:href|src)="([^"#]+)"/g)].map(match=>match[1]).filter(value=>!value.startsWith('http')&&!value.startsWith('mailto:'));
[...new Set(localReferences)].forEach(file=>assert(fs.existsSync(path.resolve(file)),`HTML references missing local asset: ${file}`));
const css=fs.readFileSync('styles.css','utf8');
assert((css.match(/\{/g)||[]).length===(css.match(/\}/g)||[]).length,'CSS braces are unbalanced');
const manifest=JSON.parse(fs.readFileSync('manifest.webmanifest','utf8'));
assert(manifest.name&&manifest.icons?.length,'Web app manifest is incomplete');
assert(/andrews-stardew-almanac-v8/.test(fs.readFileSync('service-worker.js','utf8')),'Service worker cache version was not advanced for the product update');

if(failures.length){console.error(failures.map(message=>`- ${message}`).join('\n'));process.exit(1)}
console.log(`Validated 46 characters, 72 fish, 79 bundle definitions, ${Object.values(data.collections).reduce((sum,items)=>sum+items.length,0)} collection entries, and ${mappedTargets.length}/${totalTargets} save-ID name matches.`);
