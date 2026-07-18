const $=selector=>document.querySelector(selector);
const $$=selector=>[...document.querySelectorAll(selector)];
const STORAGE_KEY='almanacState';
const PROFILE_KEY='almanacProfiles';
const VIEW_IDS=['home','calendar','villagers','fish','bundles','crops','collections'];
const SEASONS=['Spring','Summer','Fall','Winter'];
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
let storageRecovered=false;
let pendingSaveImport=null;
let installPrompt=null;
let wizardSelection={};

const escapeHtml=value=>String(value??'').replace(/[&<>"]/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[character]));
const itemName=item=>typeof item==='string'?item:item.name;
const fishKey=name=>`fish:${name}`;
const collectionKey=(group,item)=>group==='collectionFish'?fishKey(itemName(item)):`collection:${group}:${itemName(item)}`;
const bundleKey=(mode,bundle,index)=>`bundle:${mode}:${bundle.room}:${bundle.name}:${index}`;
const activeBundleKey=bundle=>`${bundle.room}:${bundle.name}`;
const profileStorageKey=id=>id==='default'?STORAGE_KEY:`${STORAGE_KEY}:${id}`;

function loadProfileRegistry(){
  try{
    const parsed=JSON.parse(localStorage.getItem(PROFILE_KEY)||'null');
    if(parsed?.active&&parsed?.items?.[parsed.active])return parsed;
  }catch(error){}
  return{active:'default',items:{default:{id:'default',name:'My Farm'}}};
}
let profileRegistry=loadProfileRegistry();
function saveProfileRegistry(){localStorage.setItem(PROFILE_KEY,JSON.stringify(profileRegistry))}

function freshState(){
  return {
    schema:4,checked:{},remixedActive:{},importedRooms:{},hearts:{},ownedSeeds:{},pins:{},season:'Spring',day:1,weather:'Any',
    bundleMode:'standard',magicBait:false,lastSavedAt:null,lastBackupAt:null,lastSaveImportAt:null,
    access:{communityCenter:true,desert:false,sewers:false,gingerIsland:false,greenhouse:false,movieTheater:false},
    cropSettings:{area:'Outdoors',season:'Spring',year:'1',day:1,horizon:'28',gold:5000,tiles:40,fertilizer:'0',quality:'1',tiller:false,agriculturist:false,paddyIrrigation:false,processing:'raw',artisan:false}
  };
}

function loadState(profileId=profileRegistry.active){
  try{
    const parsed=JSON.parse(localStorage.getItem(profileStorageKey(profileId))||'{}');
    if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)) throw new Error('Invalid saved state');
    const base=freshState();
    return {...base,...parsed,checked:{...(parsed.checked||{})},remixedActive:{...(parsed.remixedActive||{})},importedRooms:{...(parsed.importedRooms||{})},hearts:{...(parsed.hearts||{})},ownedSeeds:{...(parsed.ownedSeeds||{})},pins:{...(parsed.pins||{})},access:{...base.access,...(parsed.access||{})},cropSettings:{...base.cropSettings,...(parsed.cropSettings||{})}};
  }catch(error){storageRecovered=true;return freshState()}
}

let state=loadState();
function normalizeState(){
  if(!SEASONS.includes(state.season)) state.season='Spring';
  state.day=Math.max(1,Math.min(28,Number(state.day)||1));
  if(!['Any','Sun','Rain'].includes(state.weather)) state.weather='Any';
  if(!['standard','remixed'].includes(state.bundleMode)) state.bundleMode='standard';
  ['checked','remixedActive','importedRooms','hearts','ownedSeeds','pins'].forEach(key=>{if(!state[key]||typeof state[key]!=='object'||Array.isArray(state[key]))state[key]={}});
  state.access={...freshState().access,...(state.access||{})};
  state.magicBait=Boolean(state.magicBait);
}
normalizeState();

function migrateProgress(){
  data.fish.forEach(fish=>{
    const current=fishKey(fish.name),legacy=`collection:collectionFish${fish.name}`;
    if(state.checked[current]===undefined&&state.checked[legacy]!==undefined) state.checked[current]=state.checked[legacy];
  });
  Object.entries(data.collections).forEach(([group,items])=>{
    if(group==='collectionFish') return;
    items.forEach(item=>{
      const current=collectionKey(group,item),legacy=`collection:${group}${itemName(item)}`;
      if(state.checked[current]===undefined&&state.checked[legacy]!==undefined) state.checked[current]=state.checked[legacy];
    });
  });
  data.bundleSets.standard.forEach(bundle=>bundle.items.forEach((item,index)=>{
    const current=bundleKey('standard',bundle,index),legacyIndexed=`bundle:${bundle.name}:${index}`,legacyNamed=`bundle:${bundle.name}${item}`;
    if(state.checked[current]===undefined){
      if(state.checked[legacyIndexed]!==undefined) state.checked[current]=state.checked[legacyIndexed];
      else if(state.checked[legacyNamed]!==undefined) state.checked[current]=state.checked[legacyNamed];
    }
  }));
  state.schema=4;
}
migrateProgress();

function syncSeasonBrand(){document.documentElement.dataset.season=state.season.toLowerCase()}
syncSeasonBrand();

function toast(message){
  const element=$('#toast');
  element.textContent=message;element.classList.add('show');clearTimeout(toast.timer);
  toast.timer=setTimeout(()=>element.classList.remove('show'),2600);
}

function saveState(showMessage=false){
  state.lastSavedAt=new Date().toISOString();
  try{
    localStorage.setItem(profileStorageKey(profileRegistry.active),JSON.stringify(state));
    if(showMessage) toast('Progress saved on this device');
  }catch(error){toast('Progress could not be saved on this device')}
  updateProgress();renderStorageStatus();
}

const landingPage=$('#landingPage'),landingGate=$('#landingGate'),appFrame=$('#appFrame');
function showLanding(){landingPage.hidden=false;appFrame.hidden=true;window.scrollTo({top:0,behavior:'auto'})}
function showApp(view='home',focus=false){
  landingPage.hidden=true;appFrame.hidden=false;
  $$('.view').forEach(section=>section.classList.toggle('active',section.id===view));
  $$('.nav-link').forEach(button=>{
    const active=button.dataset.view===view;button.classList.toggle('active',active);
    if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
    if(active)button.scrollIntoView({behavior:reduceMotion.matches?'auto':'smooth',block:'nearest',inline:'center'});
  });
  document.title=view==='home'?"Andrew's Stardew Almanac":`${view[0].toUpperCase()+view.slice(1)} · Andrew's Stardew Almanac`;
  window.scrollTo({top:0,behavior:reduceMotion.matches?'auto':'smooth'});
  requestAnimationFrame(()=>{
    const activeView=$('#'+view);
    activeView?.querySelectorAll('.brand-reveal').forEach(item=>{
      const bounds=item.getBoundingClientRect();
      if((bounds.top<window.innerHeight*.96&&bounds.bottom>0)||bounds.height>window.innerHeight*1.25)item.classList.add('is-visible');
    });
  });
  if(focus)$('#mainContent').focus({preventScroll:true});
}
function navigate(view){if(!VIEW_IDS.includes(view))view='home';if(location.hash.slice(1)===view)showApp(view,true);else location.hash=view}
function routeFromHash(focus=false){const view=location.hash.slice(1);if(VIEW_IDS.includes(view))showApp(view,focus);else showLanding()}

$('#enterAlmanac').addEventListener('click',()=>navigate('home'));
$('#skipIntro').addEventListener('click',event=>{event.preventDefault();navigate('home')});
$$('.nav-link').forEach(button=>button.addEventListener('click',()=>navigate(button.dataset.view)));
$$('[data-jump]').forEach(button=>button.addEventListener('click',()=>navigate(button.dataset.jump)));
window.addEventListener('hashchange',()=>routeFromHash(true));
if('IntersectionObserver'in window){new IntersectionObserver(entries=>entries.forEach(entry=>landingGate.classList.toggle('revealed',entry.isIntersecting)),{threshold:.3}).observe(landingGate)}else landingGate.classList.add('revealed');

for(let day=1;day<=28;day++)$('#daySelect').add(new Option(day,day));
function syncProfileControls(){
  const select=$('#profileSelect');
  select.innerHTML=Object.values(profileRegistry.items).map(profile=>`<option value="${escapeHtml(profile.id)}">${escapeHtml(profile.name)}</option>`).join('');
  select.value=profileRegistry.active;
  $('#profileNameInput').value=profileRegistry.items[profileRegistry.active]?.name||'';
}
function syncAccessControls(){
  $$('[data-access]').forEach(input=>{input.checked=Boolean(state.access[input.dataset.access])});
  const greenhouseOption=$('#cropArea').querySelector('option[value="Greenhouse"]'),islandOption=$('#cropArea').querySelector('option[value="Ginger Island"]');
  greenhouseOption.disabled=!state.access.greenhouse;islandOption.disabled=!state.access.gingerIsland;
  if($('#cropArea').selectedOptions[0]?.disabled){state.cropSettings.area='Outdoors';$('#cropArea').value='Outdoors'}
}
function syncGlobalControls(){
  $('#seasonSelect').value=state.season;$('#daySelect').value=String(state.day);$('#weatherSelect').value=state.weather;$('#bundleMode').value=state.bundleMode;$('#magicBait').checked=state.magicBait;
}
syncProfileControls();
syncGlobalControls();

function conditionAccessible(condition){
  const location=condition.location||'';
  if(condition.region==='Ginger Island'||/Ginger Island|Pirate Cove|Volcano/i.test(location)){
    if(!state.access.gingerIsland&&/\//.test(location)&&/Ocean|Mines/i.test(location))return true;
    return state.access.gingerIsland;
  }
  if(/Desert/i.test(location))return state.access.desert;
  if(/Sewer|Mutant Bug/i.test(location)){
    if(!state.access.sewers&&/\//.test(location)&&/Mountain|Mines|Secret Woods|Witch/i.test(location))return true;
    return state.access.sewers;
  }
  return true;
}
function conditionMatches(condition,{season='all',weather='all',region='all',magicBait=false,respectAccess=true}={}){
  if(respectAccess&&!conditionAccessible(condition))return false;
  const seasonMatch=season==='all'||condition.seasons.includes('All')||condition.seasons.includes(season);
  const weatherMatch=weather==='all'||weather==='Any'||condition.weather==='Any'||condition.weather===weather;
  const regionMatch=region==='all'||condition.region===region;
  if(!regionMatch)return false;
  if(magicBait){
    if(condition.eventLocked&&season!=='all'&&!seasonMatch)return false;
    return true;
  }
  return seasonMatch&&weatherMatch;
}
function matchingConditions(fish,filters){return fish.conditions.filter(condition=>conditionMatches(condition,filters))}
function availableFish(season,weather){
  return data.fish.filter(fish=>matchingConditions(fish,{season,weather,region:'all',magicBait:state.magicBait}).some(condition=>condition.region!=='Crab Pot'));
}

function currentChanged(){
  state.season=$('#seasonSelect').value;state.day=Number($('#daySelect').value);state.weather=$('#weatherSelect').value;
  syncSeasonBrand();saveState();renderDashboard();renderCalendar();renderTodayPriorities();
}
['seasonSelect','daySelect','weatherSelect'].forEach(id=>$('#'+id).addEventListener('change',currentChanged));

function dayInfo(season,day){
  const calendar=data.calendar[season]?.[day]||{};
  const events=(calendar.events||[]).filter(event=>!/Desert Festival/i.test(event)||state.access.desert);
  return {events,birthdays:calendar.birthdays||[],fish:availableFish(season,state.weather)};
}

function renderDashboard(){
  const info=dayInfo(state.season,state.day);$('#heroDate').textContent=`${state.season} ${state.day}`;
  $('#weatherBadge').textContent=state.weather==='Any'?'ANY WEATHER':`${state.weather.toUpperCase()} WEATHER`;
  const rows=[];
  if(info.events.length)rows.push(['◆','Event',info.events.join(' · ')]);
  if(info.birthdays.length)rows.push(['♥','Birthday',info.birthdays.join(', ')]);
  const preview=info.fish.slice(0,5).map(fish=>fish.name).join(', ');
  rows.push(['≈',state.magicBait?'Magic Bait options':'Available fish',preview?`${preview}${info.fish.length>5?` · +${info.fish.length-5} more`:''}`:'No matching fish in the current filters']);
  rows.push(['▦','Season note',state.season==='Winter'?'Powdermelon grows outdoors; fishing, mining, and upgrades remain strong options.':'Check seed availability as well as the last safe planting day before buying.']);
  $('#dayBrief').innerHTML=rows.map(row=>`<div class="brief-item"><span>${row[0]}</span><div><strong>${row[1]}</strong><p>${row[2]}</p></div></div>`).join('');
}

const pinId=(type,title)=>`${type}:${title}`;
function pinButton(type,title,view,subtitle='',group=''){
  const id=pinId(type,title),active=Boolean(state.pins[id]);
  return`<button class="pin-button ${active?'active':''}" type="button" data-pin-toggle="${escapeHtml(id)}" data-pin-type="${escapeHtml(type)}" data-pin-title="${escapeHtml(title)}" data-pin-view="${escapeHtml(view)}" data-pin-subtitle="${escapeHtml(subtitle)}" data-pin-group="${escapeHtml(group)}" aria-label="${active?'Remove':'Add'} ${escapeHtml(title)} ${active?'from':'to'} farm plan" aria-pressed="${active}">${active?'★':'☆'}</button>`;
}
function pinAvailability(pin){
  if(pin.type==='fish')return availableFish(state.season,state.weather).some(fish=>fish.name===pin.title)?'Available with today’s filters':'Not available with today’s filters';
  if(pin.type==='crop')return ALL_CROPS.find(crop=>crop.name===pin.title)?.seasons.includes(state.season)?`Available in ${state.season}`:`Not an outdoor ${state.season} crop`;
  if(pin.type==='bundle')return state.access.communityCenter?'Community Center goal':'Community Center is marked locked';
  return pin.subtitle||'Pinned goal';
}
function renderPinnedGoals(){
  const pins=Object.values(state.pins);
  $('#pinnedCount').textContent=`${pins.length} ITEM${pins.length===1?'':'S'}`;
  $('#pinnedGoals').innerHTML=pins.length?pins.map(pin=>`<article class="pinned-item"><button class="pinned-open" type="button" data-pin-open="${escapeHtml(pin.view)}" data-pin-query="${escapeHtml(pin.title)}" data-search-group="${escapeHtml(pin.group||'')}"><strong>${escapeHtml(pin.title)}</strong><span>${escapeHtml(pinAvailability(pin))}</span></button><button class="pin-remove" type="button" data-pin-remove="${escapeHtml(pin.id)}" aria-label="Remove ${escapeHtml(pin.title)} from farm plan">×</button></article>`).join(''):'<div class="priority-empty">Pin fish, villagers, bundles, crops, or collection entries to build a personal farm plan.</div>';
}
function normalizeBundleItem(item){return String(item).replace(/\([^)]*\)/g,'').replace(/^\d+\s+/,'').replace(/^(gold|silver|iridium) quality\s+/i,'').trim()}
function unfinishedBundleItems(bundle){return bundle.items.filter((item,index)=>!state.checked[bundleKey(state.bundleMode,bundle,index)]).map(normalizeBundleItem)}
function actionableBundleItems(bundle,availableNames){
  if(!state.access.communityCenter||bundleDone(bundle)>=bundle.required)return[];
  if(bundle.room==='Abandoned JojaMart'&&!state.access.movieTheater)return[];
  const seasonal=bundle.name.match(/^(Spring|Summer|Fall|Winter)/)?.[1];
  if(seasonal&&seasonal!==state.season)return[];
  const unfinished=unfinishedBundleItems(bundle);
  if(bundle.room==='Fish Tank')return unfinished.filter(item=>availableNames.has(item));
  if(bundle.room==='Pantry')return unfinished.filter(item=>ALL_CROPS.some(crop=>item.toLowerCase().includes(crop.name.toLowerCase())&&crop.seasons.includes(state.season))||/Animal|Artisan/i.test(bundle.name));
  return unfinished.slice(0,3);
}
function renderTodayPriorities(){
  const info=dayInfo(state.season,state.day),priorities=[],availableNames=new Set(info.fish.map(fish=>fish.name));
  info.events.forEach(name=>priorities.push({icon:'◆',title:name,body:`Public event on ${state.season} ${state.day}.`}));
  info.birthdays.forEach(name=>{
    const villager=data.villagers.find(item=>item.name===name),gifts=villager?.loves?.slice(0,3).join(', ');
    priorities.push({icon:'♥',title:`${name}'s birthday`,body:gifts?`Loved options: ${gifts}.`:'Check the Villager guide before gifting.'});
  });
  info.fish.filter(fish=>!state.checked[fishKey(fish.name)]).slice(0,5).forEach(fish=>{
    const condition=matchingConditions(fish,{season:state.season,weather:state.weather,region:'all',magicBait:state.magicBait}).find(item=>item.region!=='Crab Pot');
    priorities.push({icon:'≈',title:`Catch ${fish.name}`,body:`${condition?.location||fish.location} · ${condition?.time||fish.time}`});
  });
  const cropBoost=Number(state.cropSettings.fertilizer)+(state.cropSettings.agriculturist?.1:0),deadlineGrowth=crop=>boostedGrowth(state.cropSettings.paddyIrrigation?(crop.name==='Unmilled Rice'?6:crop.name==='Taro Root'?7:crop.grow):crop.grow,cropBoost);
  const plantingDeadlines=ALL_CROPS.filter(crop=>crop.name!=='Tea Leaves'&&crop.seasons.includes(state.season)&&outdoorWindow(crop,state.season,state.day)===deadlineGrowth(crop)).map(crop=>crop.name).slice(0,6);
  if(plantingDeadlines.length)priorities.push({icon:'◇',title:'Last safe planting day',body:`With your saved growth settings: ${plantingDeadlines.join(', ')}.`});
  activeBundles().filter(isBundleEnabled).forEach(bundle=>{
    const available=actionableBundleItems(bundle,availableNames);if(!available.length)return;
    priorities.push({icon:'▣',title:bundle.name,body:`Available now: ${available.slice(0,3).join(', ')}${available.length>3?'…':''}.`});
  });
  const visible=priorities.slice(0,10);
  $('#priorityCount').textContent=`${visible.length} ITEM${visible.length===1?'':'S'}`;
  $('#todayPriorities').innerHTML=visible.length?visible.map(item=>`<article class="priority-item"><span>${item.icon}</span><div><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.body)}</p></div></article>`).join(''):'<div class="priority-empty">Nothing urgent is showing for the locations you have unlocked. Advance the day, change the weather, or enjoy an open-ended valley day.</div>';
  const future=state.access.communityCenter?activeBundles().filter(isBundleEnabled).filter(bundle=>bundleDone(bundle)<bundle.required).map(bundle=>({bundle,season:bundle.name.match(/^(Spring|Summer|Fall|Winter)/)?.[1]})).filter(item=>item.season&&item.season!==state.season).slice(0,6):[];
  $('#futurePriorities').hidden=!future.length;$('#futurePriorityList').innerHTML=future.map(item=>`<span>${escapeHtml(item.season)} · ${escapeHtml(item.bundle.name)}</span>`).join('');
}

function renderDataPanel(){
  const standardCount=data.bundleSets.standard.length-1;
  const metrics=[['46','characters'],[String(data.fish.length),'fish entries'],[String(standardCount),'CC bundles'],[String(Object.values(data.collections).reduce((sum,items)=>sum+items.length,0)),'checklist entries']];
  $('#dataMetrics').innerHTML=metrics.map(([value,label])=>`<div class="data-metric"><strong>${value}</strong><span>${label}</span></div>`).join('');
  $('#dataBaseline').textContent=`PC ${data.meta.gameVersion} baseline · ${data.meta.platformNote} · reviewed ${data.meta.dataReviewed}.`;
  $('#sourceLinks').innerHTML=data.sources.map(source=>`<a href="${source.url}" target="_blank" rel="noreferrer">${source.label} ↗</a>`).join('');
}

function renderCalendar(){
  const season=$('#calendarSeason').value,filter=$('#calendarFilter').value,fishCount=availableFish(season,state.weather).length,grid=$('#calendarGrid');grid.innerHTML='';
  for(let day=1;day<=28;day++){
    const info=data.calendar[season][day]||{},tags=[];
    if(info.birthdays?.length&&(filter==='all'||filter==='birthday'))info.birthdays.forEach(name=>tags.push(`<span class="tag-birthday">♥ ${name}</span>`));
    if(info.events?.length&&(filter==='all'||filter==='festival'))info.events.forEach(name=>tags.push(`<span class="tag-festival">◆ ${name}</span>`));
    if(filter==='all'||filter==='fish')tags.push(`<span class="tag-fish">≈ ${fishCount} fish</span>`);
    const button=document.createElement('button');button.type='button';button.className='calendar-day';
    button.setAttribute('aria-label',`${season} ${day}${info.birthdays?.length?`, birthday: ${info.birthdays.join(', ')}`:''}${info.events?.length?`, event: ${info.events.join(', ')}`:''}`);
    button.innerHTML=`<span class="num">${day}</span><div class="calendar-tags">${tags.slice(0,4).join('')}</div>`;
    button.addEventListener('click',()=>showCalendarDetail(season,day,button));grid.append(button);
  }
}
function showCalendarDetail(season,day,button){
  $$('.calendar-day').forEach(item=>item.classList.remove('selected'));button.classList.add('selected');
  const info=dayInfo(season,day),fishNames=info.fish.slice(0,14).map(fish=>fish.name).join(', ');
  $('#calendarDetail').innerHTML=`<h3>${season} ${day}</h3><div class="detail-list"><div><strong>EVENT</strong>${info.events.join(' · ')||'No festival or event'}</div><div><strong>BIRTHDAY</strong>${info.birthdays.join(', ')||'No birthday'}</div><div><strong>AVAILABLE FISH</strong>${fishNames||'No matching fish'}${info.fish.length>14?` · +${info.fish.length-14} more`:''}</div><div><strong>PLANNER NOTE</strong>${day>20?'Check seed access and boosted growth before starting a slow crop.':'Plenty of season remains for regular farm plans.'}</div></div>`;
}
$('#calendarSeason').addEventListener('change',renderCalendar);$('#calendarFilter').addEventListener('change',renderCalendar);

let villagerFilter='all';
function heartOptions(villager){
  const max=villager.marriage||villager.name==='Krobus'?14:10,current=Math.min(max,Number(state.hearts[villager.name])||0);
  return Array.from({length:max+1},(_,value)=>`<option value="${value}" ${value===current?'selected':''}>${value} heart${value===1?'':'s'}</option>`).join('');
}
function giftTagList(items,className=''){return items.map(item=>`<span class="${className}">${escapeHtml(item)}</span>`).join('')}
function renderUniversalGiftGuide(){
  const universal=data.universalGiftTastes;
  $('#universalGiftGuide').innerHTML=`<div class="universal-gift-copy"><p class="kicker">UNIVERSAL GIFT RULES</p><h3>Gifts shared across the valley</h3><p>These apply to every giftable character unless their card lists an override. Personal loves and likes are shown separately on each card.</p></div><div class="universal-gift-groups"><section><strong>UNIVERSAL LOVES</strong><div class="gift-tags">${giftTagList(universal.loves,'universal-love-tag')}</div><small>Haley hates Prismatic Shard. Penny hates Rabbit's Foot.</small></section><section><strong>UNIVERSAL LIKES</strong><div class="gift-tags">${giftTagList(universal.likes,'universal-like-tag')}</div><small>${escapeHtml(universal.likeRule)}</small></section></div>`;
}
function universalLoveRule(villager){
  const exceptions=data.universalGiftTastes.loveExceptions[villager.name]||[];
  return exceptions.length?`All Universal Loves except ${exceptions.join(', ')}`:'All Universal Loves';
}
function renderVillagers(){
  const query=$('#villagerSearch').value.trim().toLowerCase(),giftableCount=data.villagers.filter(v=>v.giftable!==false).length;
  const villagers=data.villagers.filter(villager=>{
    const giftable=villager.giftable!==false;
    const group=villagerFilter==='all'||(villagerFilter==='marriage'&&villager.marriage)||(villagerFilter==='townspeople'&&giftable&&!villager.marriage)||(villagerFilter==='easy'&&giftable&&villager.easy)||(villagerFilter==='nongiftable'&&!giftable);
    return group&&JSON.stringify(villager).toLowerCase().includes(query);
  }).sort((a,b)=>a.name.localeCompare(b.name));
  $('#villagerCount').textContent=`Showing ${villagers.length} of ${data.villagers.length} characters · ${giftableCount} accept gifts`;
  $('#villagerGrid').innerHTML=villagers.map(v=>v.giftable===false?`<article class="panel villager-card npc-card"><div class="card-title-row"><h3>${v.name}</h3>${pinButton('villager',v.name,'villagers',v.role)}</div><div class="villager-meta"><span>${v.role}</span><span>NON-GIFTABLE NPC</span></div><p class="npc-note">This character is part of the valley, but does not accept gifts or have a friendship meter.</p></article>`:`<article class="panel villager-card"><div class="card-title-row"><h3>${v.name}</h3>${pinButton('villager',v.name,'villagers',v.birthday)}</div><div class="villager-meta"><span>${v.birthday}</span><span>${v.marriage?'MARRIAGE CANDIDATE':'TOWNSPERSON'}</span></div><div class="heart-control"><label for="hearts-${v.name.replace(/\W/g,'')}">Relationship progress<span class="heart-pips">${'♥'.repeat(Math.min(14,Number(state.hearts[v.name])||0))||'—'}</span></label><select id="hearts-${v.name.replace(/\W/g,'')}" data-hearts="${v.name}">${heartOptions(v)}</select></div><div class="gift-group loves"><div class="gift-group-head"><strong>PERSONAL LOVES</strong><span>${v.loves.length}</span></div><div class="gift-tags">${giftTagList(v.loves)}</div><p class="universal-rule"><b>+</b> ${escapeHtml(universalLoveRule(v))}</p></div><div class="gift-group likes"><div class="gift-group-head"><strong>PERSONAL LIKES</strong><span>${v.likes.length}</span></div><div class="gift-tags">${giftTagList(v.likes)}</div><p class="universal-rule"><b>+</b> Universal Likes, subject to the personal overrides below</p></div><details class="gift-exclusions"><summary>Personal overrides and exclusions (${v.giftExclusions.length})</summary><div class="gift-tags">${giftTagList(v.giftExclusions,'exclusion-tag')}</div></details></article>`).join('')||'<p class="muted">No characters match those filters.</p>';
}
$('#villagerSearch').addEventListener('input',renderVillagers);
$$('[data-vfilter]').forEach(button=>button.addEventListener('click',()=>{
  $$('[data-vfilter]').forEach(item=>{item.classList.remove('active');item.setAttribute('aria-pressed','false')});
  button.classList.add('active');button.setAttribute('aria-pressed','true');villagerFilter=button.dataset.vfilter;renderVillagers();
}));

function displayConditions(conditions,field){
  return conditions.map(condition=>`<div class="fish-condition"><span class="region-label">${condition.region}</span>${field==='season'?condition.seasons.join(', '):field==='time'?condition.time:field==='weather'?`<span class="weather-pill weather-${condition.weather.toLowerCase()}">${condition.weather}</span>`:condition.location}</div>`).join('');
}
function renderFish(){
  const query=$('#fishSearch').value.trim().toLowerCase(),season=$('#fishSeason').value,weather=$('#fishWeather').value,region=$('#fishRegion').value,uncaught=$('#uncaughtOnly').checked;
  const filters={season,weather,region,magicBait:state.magicBait};
  const fish=data.fish.map(item=>({item,conditions:matchingConditions(item,filters)})).filter(({item,conditions})=>conditions.length&&JSON.stringify(item).toLowerCase().includes(query)&&(!uncaught||!state.checked[fishKey(item.name)]));
  $('#fishCount').textContent=`Showing ${fish.length} of ${data.fish.length} collection entries${state.magicBait?' · Magic Bait active':''}`;
  $('#fishTable').innerHTML=fish.map(({item,conditions})=>`<tr><td data-label="Caught"><input class="check" type="checkbox" aria-label="Mark ${item.name} caught" data-check="${fishKey(item.name)}" ${state.checked[fishKey(item.name)]?'checked':''}></td><td data-label="Fish"><div class="table-title-row"><strong>${item.name}</strong>${pinButton('fish',item.name,'fish',item.location)}</div></td><td data-label="Season">${displayConditions(conditions,'season')}</td><td data-label="Time">${displayConditions(conditions,'time')}</td><td data-label="Weather">${displayConditions(conditions,'weather')}</td><td data-label="Location">${displayConditions(conditions,'location')}</td></tr>`).join('')||'<tr><td colspan="6" class="empty-cell">No fish match those filters.</td></tr>';
}
['fishSearch','fishSeason','fishWeather','fishRegion','uncaughtOnly'].forEach(id=>$('#'+id).addEventListener(id==='fishSearch'?'input':'change',renderFish));
$('#magicBait').addEventListener('change',()=>{state.magicBait=$('#magicBait').checked;saveState();renderFish();renderDashboard();renderCalendar();renderTodayPriorities()});

function activeBundles(){return data.bundleSets[state.bundleMode]}
function isBundleEnabled(bundle){return state.bundleMode==='standard'||Boolean(state.remixedActive[activeBundleKey(bundle)])}
function bundleChecked(bundle){return bundle.items.filter((_,index)=>state.checked[bundleKey(state.bundleMode,bundle,index)]).length}
function bundleDone(bundle){return state.importedRooms[bundle.room]?bundle.required:bundleChecked(bundle)}
function renderBundles(){
  const status=$('#bundleFilter').value,room=$('#bundleRoom').value;
  const bundles=activeBundles().filter(bundle=>{
    const enabled=isBundleEnabled(bundle),complete=enabled&&bundleDone(bundle)>=bundle.required;
    return(room==='all'||bundle.room===room)&&(status==='all'||(status==='complete'&&complete)||(status==='incomplete'&&enabled&&!complete));
  });
  const selected=state.bundleMode==='remixed'?activeBundles().filter(isBundleEnabled).length:activeBundles().length;
  $('#bundleCount').textContent=state.bundleMode==='remixed'?`${selected} of ${activeBundles().length} pool options selected`:`${activeBundles().length} bundles including The Missing Bundle`;
  $('#bundleModeNote').textContent=state.bundleMode==='remixed'?'Use “Set up remixed save” to select the exact cards in your Community Center. Only selected cards count toward overall progress.':'Tracks all 30 standard Community Center bundles plus The Missing Bundle.';
  $('#openRemixWizard').hidden=state.bundleMode!=='remixed';
  $('#bundleGrid').innerHTML=bundles.map(bundle=>{
    const enabled=isBundleEnabled(bundle),done=bundleDone(bundle),optional=bundle.required<bundle.items.length,imported=Boolean(state.importedRooms[bundle.room]);
    return `<article class="panel bundle-card ${enabled?'':'bundle-disabled'}" data-bundle-card><header><div><span class="bundle-room">${bundle.room}</span><h3>${bundle.name}</h3>${optional?`<small class="bundle-requirement">Choose ${bundle.required} of ${bundle.items.length}</small>`:''}${imported?'<small class="bundle-imported">ROOM COMPLETION CONFIRMED BY SAVE</small>':''}</div><div class="bundle-head-actions">${pinButton('bundle',bundle.name,'bundles',bundle.room)}<span class="bundle-progress">${Math.min(done,bundle.required)}/${bundle.required}</span></div></header>${state.bundleMode==='remixed'?`<label class="bundle-selector"><input type="checkbox" data-remixed-active="${activeBundleKey(bundle)}" ${enabled?'checked':''}> Track this bundle</label>`:''}${imported?'<p class="bundle-import-note">The save confirms this room is complete. Exact donated item choices remain unchecked unless you record them manually.</p>':''}<div class="bundle-items">${bundle.items.map((item,index)=>{const check=bundleKey(state.bundleMode,bundle,index),checked=Boolean(state.checked[check]);return `<label class="bundle-item ${checked?'done':''}"><input class="check" type="checkbox" data-check="${check}" ${checked?'checked':''} ${enabled?'':'disabled'}>${item}</label>`}).join('')}</div></article>`;
  }).join('')||'<p class="muted">No bundles match those filters.</p>';
}
$('#bundleMode').addEventListener('change',()=>{state.bundleMode=$('#bundleMode').value;$('#bundleFilter').value='all';saveState();renderBundles();renderTodayPriorities()});
$('#bundleFilter').addEventListener('change',renderBundles);$('#bundleRoom').addEventListener('change',renderBundles);

const ROOM_TARGETS=Object.fromEntries(Object.entries(data.bundleSets.standard.reduce((rooms,bundle)=>{rooms[bundle.room]=(rooms[bundle.room]||0)+1;return rooms},{})).filter(([room])=>room!=='Abandoned JojaMart'));
function renderRemixWizard(){
  const rooms=[...new Set(data.bundleSets.remixed.map(bundle=>bundle.room))];
  $('#remixWizardRooms').innerHTML=rooms.map(room=>{
    const bundles=data.bundleSets.remixed.filter(bundle=>bundle.room===room),selected=bundles.filter(bundle=>wizardSelection[activeBundleKey(bundle)]).length,target=ROOM_TARGETS[room]||1,status=selected===target?'valid':selected>target?'over':'';
    return `<section class="wizard-room" data-wizard-room="${room}"><header><h3>${room}</h3><span class="wizard-count ${status}">${selected} selected · target ${target}</span></header><div class="wizard-options">${bundles.map(bundle=>`<label class="wizard-option"><input type="checkbox" data-wizard-bundle="${activeBundleKey(bundle)}" ${wizardSelection[activeBundleKey(bundle)]?'checked':''}>${bundle.name}</label>`).join('')}</div></section>`;
  }).join('');
}
$('#openRemixWizard').addEventListener('click',()=>{wizardSelection={...state.remixedActive};renderRemixWizard();$('#remixWizard').showModal()});
$('#remixWizardRooms').addEventListener('change',event=>{const input=event.target.closest('[data-wizard-bundle]');if(!input)return;wizardSelection[input.dataset.wizardBundle]=input.checked;renderRemixWizard()});
$('#saveRemixSetup').addEventListener('click',event=>{
  event.preventDefault();
  const selectedByRoom={};data.bundleSets.remixed.forEach(bundle=>{if(wizardSelection[activeBundleKey(bundle)])selectedByRoom[bundle.room]=(selectedByRoom[bundle.room]||0)+1});
  const irregular=Object.entries(ROOM_TARGETS).filter(([room,target])=>(selectedByRoom[room]||0)!==target);
  if(irregular.length&&!confirm('Some rooms do not match the usual number of bundle cards. Save this partial setup anyway?'))return;
  state.remixedActive={...wizardSelection};saveState(true);renderBundles();renderTodayPriorities();$('#remixWizard').close();
});

const SPECIAL_SEASONS={
  'Ancient Fruit':['Spring','Summer','Fall'],'Cactus Fruit':[],'Fiber':['Spring','Summer','Fall','Winter'],'Pineapple':['Summer'],'Qi Fruit':['Spring','Summer','Fall','Winter'],'Taro Root':['Summer'],'Sweet Gem Berry':['Fall'],'Tea Leaves':['Spring','Summer','Fall']
};
function cropCatalog(){
  const catalog=new Map();
  Object.entries(data.crops).forEach(([season,crops])=>crops.forEach(crop=>{
    if(!catalog.has(crop.name))catalog.set(crop.name,{...crop,seasons:[]});
    const entry=catalog.get(crop.name),seasons=season==='Special'?(SPECIAL_SEASONS[crop.name]||[]):[season];
    entry.seasons=[...new Set([...entry.seasons,...seasons])];if(crop.note&&!entry.note)entry.note=crop.note;
  }));
  return [...catalog.values()];
}
const ALL_CROPS=cropCatalog();
function saveCropSettings(){
  state.cropSettings={area:$('#cropArea').value,season:$('#cropSeason').value,year:$('#cropYear').value,day:Number($('#cropDay').value)||1,horizon:$('#cropHorizon').value,gold:Number($('#cropGold').value)||0,tiles:Number($('#cropTiles').value)||1,fertilizer:$('#cropFertilizer').value,quality:$('#cropQuality').value,tiller:$('#tiller').checked,agriculturist:$('#agriculturist').checked,paddyIrrigation:$('#paddyIrrigation').checked,processing:$('#cropProcessing').value,artisan:$('#artisan').checked};
}
function syncCropSettings(){
  const settings=state.cropSettings;$('#cropArea').value=settings.area;$('#cropSeason').value=settings.season;$('#cropYear').value=settings.year;$('#cropDay').value=settings.day;$('#cropHorizon').value=settings.horizon;$('#cropGold').value=settings.gold;$('#cropTiles').value=settings.tiles;$('#cropFertilizer').value=settings.fertilizer;$('#cropQuality').value=settings.quality;$('#tiller').checked=settings.tiller;$('#agriculturist').checked=settings.agriculturist;$('#paddyIrrigation').checked=settings.paddyIrrigation;$('#cropProcessing').value=settings.processing;$('#artisan').checked=settings.artisan;
}
syncCropSettings();
syncAccessControls();

function outdoorWindow(crop,season,day){
  let days=28-day,index=SEASONS.indexOf(season),checked=0;
  while(checked<3){const next=SEASONS[(index+1)%4];if(!crop.seasons.includes(next))break;days+=28;index=(index+1)%4;checked++;if(index===0)break}
  return days;
}
function boostedGrowth(grow,boost){return Math.max(1,grow-Math.ceil(grow*Math.min(.43,boost)))}
function teaHarvests(currentAbsolute,growthWindow,area){
  let harvests=0;
  for(let elapsed=20;elapsed<=growthWindow;elapsed++){
    const absolute=currentAbsolute+elapsed,seasonIndex=Math.floor((((absolute-1)%112)+112)%112/28),day=((absolute-1)%28+28)%28+1;
    const winter=seasonIndex===3;
    if(day>=22&&day<=28&&(!winter||area!=='Outdoors'))harvests++;
  }
  return harvests;
}
function availabilityWarning(crop,year,season,day){
  const access=data.cropAvailability[crop.name];if(!access)return'';
  if(access.unlock==='Desert'&&!state.access.desert)return`Locked for this farm: ${access.source}.`;
  if(access.unlock==='Ginger Island'&&!state.access.gingerIsland)return`Locked for this farm: ${access.source}.`;
  if(access.minYear&&year<access.minYear)return`Normally unavailable: ${access.source}.`;
  if(access.availableDay&&season===access.season){
    if(day<access.availableDay)return`Not sold until ${access.season} ${access.availableDay}: ${access.source}.`;
    if(day>access.availableDay)return`The normal sale date has passed: ${access.source}.`;
  }
  if(access.unlock)return`Special access: ${access.source}.`;
  return'';
}
function cropType(crop){if(data.cropTypes.flowers.includes(crop.name))return'flower';if(data.cropTypes.vegetables.includes(crop.name))return'vegetable';return'fruit'}
function processingPlan(crop,mode,quality,tiller,artisan,totalUnits){
  const rawUnit=Math.round(crop.sell*quality*tiller),raw={name:'Raw crop',unit:rawUnit,units:totalUnits,value:Math.round(totalUnits*rawUnit)};
  const profession=artisan?1.4:1,override=data.processingOverrides[crop.name];
  if(mode==='raw')return raw;
  if(override){
    const outputs=Math.floor(totalUnits/override.units),remainder=totalUnits%override.units;
    return{name:override.name,unit:Math.round(override.value*profession),units:outputs,value:Math.round(outputs*override.value*profession+remainder*rawUnit),remainder};
  }
  if(data.cropTypes.flowers.includes(crop.name)||data.cropTypes.unprocessable.includes(crop.name))return raw;
  const type=cropType(crop),kegBase=type==='vegetable'?Math.floor(crop.sell*2.25):crop.sell*3,jarBase=crop.sell*2+50;
  const keg={name:type==='vegetable'?'Juice':'Wine',unit:Math.round(kegBase*profession)},jar={name:type==='vegetable'?'Pickles':'Jelly',unit:Math.round(jarBase*profession)};
  const chosen=mode==='keg'?keg:mode==='jar'?jar:(keg.unit>=jar.unit?keg:jar);
  return{...chosen,units:totalUnits,value:Math.round(totalUnits*chosen.unit)};
}
function dateFromAbsolute(value){const normalized=((value-1)%112+112)%112;return`${SEASONS[Math.floor(normalized/28)]} ${normalized%28+1}`}

function calculateCrops(event){
  event?.preventDefault();saveCropSettings();
  const settings=state.cropSettings,area=settings.area,season=settings.season,year=Number(settings.year),day=Math.max(1,Math.min(28,Number(settings.day)||1)),horizon=Number(settings.horizon),gold=Math.max(0,Number(settings.gold)||0),tiles=Math.max(1,Number(settings.tiles)||1),quality=Number(settings.quality),tiller=settings.tiller?1.1:1,boost=Number(settings.fertilizer)+(settings.agriculturist?.1:0),processing=settings.processing,artisan=settings.artisan;
  $('#cropHorizon').disabled=area==='Outdoors';
  const candidates=area==='Outdoors'?ALL_CROPS.filter(crop=>crop.seasons.includes(season)):ALL_CROPS;
  const currentAbsolute=SEASONS.indexOf(season)*28+day;
  const rows=candidates.map(crop=>{
    const paddyGrowth=settings.paddyIrrigation?(crop.name==='Unmilled Rice'?6:crop.name==='Taro Root'?7:crop.grow):crop.grow;
    const growth=crop.name==='Tea Leaves'?20:boostedGrowth(paddyGrowth,boost),growthWindow=area==='Outdoors'?outdoorWindow(crop,season,day):horizon;
    let harvests=0,seedCycles=1;
    if(crop.name==='Tea Leaves')harvests=teaHarvests(currentAbsolute,growthWindow,area);
    else if(growthWindow>=growth){
      if(crop.regrow)harvests=1+Math.floor((growthWindow-growth)/crop.regrow);
      else{harvests=Math.floor(growthWindow/growth);seedCycles=Math.max(1,harvests)}
    }
    const owned=Math.max(0,Number(state.ownedSeeds[crop.name])||0);
    const plants=crop.seed===0?Math.min(tiles,Math.floor(owned/seedCycles)):Math.min(tiles,Math.floor(gold/(crop.seed*seedCycles)));
    const totalUnits=plants*harvests*crop.yield,plan=processingPlan(crop,processing,quality,tiller,artisan,totalUnits);
    const cost=plants*crop.seed*seedCycles,profit=Math.round(plan.value-cost),lastAbsolute=currentAbsolute+growthWindow-growth;
    return{...crop,growth,growthWindow,harvests,seedCycles,plants,owned,totalUnits,plan,cost,profit,lastPlant:dateFromAbsolute(lastAbsolute),schedule:crop.name==='Tea Leaves'?'Harvests only on days 22–28 after maturity':area==='Outdoors'?`Latest start: ${dateFromAbsolute(lastAbsolute)}`:`First harvest: ${growth} days`,warning:availabilityWarning(crop,year,season,day)};
  }).sort((a,b)=>(b.harvests>0&&b.plants>0)-(a.harvests>0&&a.plants>0)||b.profit-a.profit||a.name.localeCompare(b.name));
  const heading=area==='Outdoors'?`${season.toUpperCase()} · DAY ${day}`:`${area.toUpperCase()} · ${horizon} DAYS`;
  $('#cropResults').innerHTML=`<div class="panel-heading"><p>RESULTS</p><span>${heading}</span></div><p class="calculation-note">Single-harvest crops are replanted on harvest day when the horizon allows. The seed budget covers every planned planting. Growth boosts shorten initial growth but not regrowth; the paddy option applies only to Rice and Taro. Tea Bushes ignore growth boosts and produce only during their calendar harvest weeks. Quality and Tiller affect raw crops, while Artisan affects processed goods.</p>${rows.map(row=>`<article class="crop-result ${row.harvests&&row.plants?'':'too-late'}"><div><div class="card-title-row"><strong>${row.name}</strong>${pinButton('crop',row.name,'crops',row.seasons.join(', '))}</div><small>${row.seedLabel||`${row.seed}g seed`} · ${row.growth}-day first harvest${row.regrow?` · ${row.regrow}-day regrowth`:''} · ${row.yield} crop${row.yield===1?'':'s'} per harvest${row.note?` · ${row.note}`:''}</small>${row.warning?`<span class="crop-warning">${row.warning}</span>`:''}${row.seed===0?`<label class="seed-owned">Seeds already owned<input type="number" min="0" max="9999" value="${row.owned}" data-owned-seeds="${row.name}" aria-label="${row.name} seeds already owned"></label>`:''}</div><span>${row.plants} plants</span><span>${row.harvests} harvest${row.harvests===1?'':'s'}</span><span>${row.schedule}</span><span>${row.harvests&&row.plants?`${row.profit.toLocaleString()}g profit · ${row.plan.name}`:row.seed===0&&row.owned===0?'Enter owned seeds':'Too late in this horizon'}</span></article>`).join('')}`;
  saveState();
}
$('#cropForm').addEventListener('submit',calculateCrops);
$('#cropForm').addEventListener('change',event=>{if(event.target.type!=='submit')calculateCrops()});
$('#cropResults').addEventListener('change',event=>{const input=event.target.closest('[data-owned-seeds]');if(!input)return;state.ownedSeeds[input.dataset.ownedSeeds]=Math.max(0,Number(input.value)||0);calculateCrops()});

let collection='shipped';
function renderCollections(){
  const query=$('#collectionSearch').value.trim().toLowerCase(),all=data.collections[collection],matches=all.filter(item=>JSON.stringify(item).toLowerCase().includes(query)),completed=all.filter(item=>state.checked[collectionKey(collection,item)]).length;
  $('#collectionCount').textContent=`${completed} of ${all.length} completed${query?` · ${matches.length} matches`:''}`;
  $('#collectionRule').textContent=data.collectionRules[collection]||'';
  $('#collectionGrid').innerHTML=matches.map(item=>{
    const name=itemName(item),detail=typeof item==='object'?[item.group,item.detail].filter(Boolean).join(' · '):'',check=collectionKey(collection,item);
    return`<article class="collection-item ${detail?'with-detail':''}"><label><input class="check" type="checkbox" data-check="${check}" ${state.checked[check]?'checked':''}><span><strong>${name}</strong>${detail?`<small>${detail}</small>`:''}</span></label>${pinButton('collection',name,'collections',detail||collection,collection)}</article>`;
  }).join('')||'<p class="muted">No collection items match that search.</p>';
}
$('#collectionSearch').addEventListener('input',renderCollections);
$$('[data-collection]').forEach(button=>button.addEventListener('click',()=>{
  $$('[data-collection]').forEach(item=>{item.classList.remove('active');item.setAttribute('aria-pressed','false')});button.classList.add('active');button.setAttribute('aria-pressed','true');collection=button.dataset.collection;$('#collectionSearch').value='';renderCollections();
}));

function globalSearchIndex(){
  const entries=[];
  data.villagers.filter(villager=>state.access.gingerIsland||!/Ginger Island|Island resident/i.test(villager.role||'')).forEach(villager=>entries.push({type:'villager',label:'Villager',title:villager.name,subtitle:villager.giftable===false?villager.role:`Loves: ${villager.loves.slice(0,4).join(', ')}`,terms:JSON.stringify(villager),view:'villagers'}));
  data.fish.filter(fish=>fish.conditions.some(condition=>conditionAccessible(condition))).forEach(fish=>entries.push({type:'fish',label:'Fish',title:fish.name,subtitle:fish.conditions.filter(conditionAccessible).map(condition=>condition.location).slice(0,2).join(' · '),terms:JSON.stringify(fish.conditions.filter(conditionAccessible)),view:'fish'}));
  if(state.access.communityCenter)activeBundles().filter(isBundleEnabled).filter(bundle=>bundle.room!=='Abandoned JojaMart'||state.access.movieTheater).forEach(bundle=>entries.push({type:'bundle',label:'Bundle',title:bundle.name,subtitle:bundle.room,terms:bundle.items.join(' '),view:'bundles',room:bundle.room}));
  ALL_CROPS.filter(crop=>{
    const access=data.cropAvailability[crop.name];
    return !(access?.unlock==='Desert'&&!state.access.desert)&&!(access?.unlock==='Ginger Island'&&!state.access.gingerIsland);
  }).forEach(crop=>entries.push({type:'crop',label:'Crop',title:crop.name,subtitle:`${crop.seasons.join(', ')||'Special'} · ${crop.grow} days`,terms:JSON.stringify(crop),view:'crops'}));
  Object.entries(data.collections).forEach(([group,items])=>{
    if(group==='journalScraps'&&!state.access.gingerIsland)return;
    items.forEach(item=>entries.push({type:'collection',label:'Collection',title:itemName(item),subtitle:typeof item==='object'?(item.detail||item.group||group):group,terms:JSON.stringify(item),view:'collections',group}));
  });
  Object.entries(data.calendar).forEach(([season,days])=>Object.entries(days).forEach(([day,info])=>{
    (info.events||[]).filter(event=>!/Desert Festival/i.test(event)||state.access.desert).forEach(event=>entries.push({type:'calendar',label:'Event',title:event,subtitle:`${season} ${day}`,view:'calendar',season}));
    (info.birthdays||[]).forEach(name=>entries.push({type:'calendar',label:'Birthday',title:`${name}'s birthday`,subtitle:`${season} ${day}`,view:'calendar',season}));
  }));
  return entries;
}
function renderGlobalSearch(){
  const query=$('#globalSearchInput').value.trim().toLowerCase(),results=$('#globalSearchResults');
  if(!query){results.innerHTML='<div class="search-empty">Start typing to search the entire almanac.</div>';return}
  const matches=globalSearchIndex().map(entry=>({...entry,haystack:`${entry.title} ${entry.subtitle} ${entry.label} ${entry.terms||''}`.toLowerCase()})).filter(entry=>entry.haystack.includes(query)).sort((a,b)=>a.title.toLowerCase()===query?-1:b.title.toLowerCase()===query?1:a.title.localeCompare(b.title)).slice(0,36);
  results.innerHTML=matches.length?matches.map(entry=>`<article class="global-search-result"><button class="search-result-open" type="button" data-search-open="${escapeHtml(entry.view)}" data-search-query="${escapeHtml(entry.title.replace(/'s birthday$/,''))}" data-search-group="${escapeHtml(entry.group||'')}" data-search-room="${escapeHtml(entry.room||'')}" data-search-season="${escapeHtml(entry.season||'')}"><span>${escapeHtml(entry.label)}</span><strong>${escapeHtml(entry.title)}</strong><small>${escapeHtml(entry.subtitle)}</small></button>${pinButton(entry.type,entry.title,entry.view,entry.subtitle,entry.group||'')}</article>`).join(''):'<div class="search-empty">No accessible almanac entries match that search.</div>';
}
function openGlobalSearch(){
  const dialog=$('#globalSearchDialog');if(!dialog.open)dialog.showModal();$('#globalSearchInput').value='';renderGlobalSearch();requestAnimationFrame(()=>$('#globalSearchInput').focus());
}
$('#openGlobalSearch').addEventListener('click',openGlobalSearch);
$('#globalSearchInput').addEventListener('input',renderGlobalSearch);
$('#globalSearchInput').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();$('#globalSearchResults').querySelector('.search-result-open')?.click()}});
document.addEventListener('keydown',event=>{
  const typing=/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||'');
  if((event.key==='/'&&!typing)||(event.key.toLowerCase()==='k'&&(event.ctrlKey||event.metaKey))){event.preventDefault();openGlobalSearch()}
});
function openSearchDestination(button){
  const view=button.dataset.searchOpen||button.dataset.pinOpen,query=button.dataset.searchQuery||button.dataset.pinQuery||'';
  if(view==='villagers'){$('#villagerSearch').value=query;renderVillagers()}
  if(view==='fish'){$('#fishSearch').value=query;$('#fishSeason').value='all';$('#fishWeather').value='all';$('#fishRegion').value='all';renderFish()}
  if(view==='bundles'){if(button.dataset.searchRoom)$('#bundleRoom').value=button.dataset.searchRoom;$('#bundleFilter').value='all';renderBundles()}
  if(view==='collections'){
    const group=button.dataset.searchGroup;if(group&&data.collections[group]){collection=group;$$('[data-collection]').forEach(item=>{const active=item.dataset.collection===group;item.classList.toggle('active',active);item.setAttribute('aria-pressed',String(active))})}
    $('#collectionSearch').value=query;renderCollections();
  }
  if(view==='calendar'&&button.dataset.searchSeason){$('#calendarSeason').value=button.dataset.searchSeason;renderCalendar()}
  if($('#globalSearchDialog').open)$('#globalSearchDialog').close();navigate(view);
}
document.addEventListener('click',event=>{
  const pin=event.target.closest('[data-pin-toggle]');
  if(pin){
    const id=pin.dataset.pinToggle;if(state.pins[id])delete state.pins[id];else state.pins[id]={id,type:pin.dataset.pinType,title:pin.dataset.pinTitle,view:pin.dataset.pinView,subtitle:pin.dataset.pinSubtitle};
    if(state.pins[id])state.pins[id].group=pin.dataset.pinGroup||'';
    saveState();renderPinnedGoals();renderVillagers();renderFish();renderBundles();renderCollections();calculateCrops();if($('#globalSearchDialog').open)renderGlobalSearch();toast(state.pins[id]?'Added to farm plan':'Removed from farm plan');return;
  }
  const remove=event.target.closest('[data-pin-remove]');if(remove){delete state.pins[remove.dataset.pinRemove];saveState();renderPinnedGoals();renderAll();return}
  const destination=event.target.closest('[data-search-open],[data-pin-open]');if(destination)openSearchDestination(destination);
});

function updateProgress(){
  const collectionKeys=new Set(data.fish.map(fish=>fishKey(fish.name)));
  Object.entries(data.collections).forEach(([group,items])=>{if(group!=='collectionFish')items.forEach(item=>collectionKeys.add(collectionKey(group,item)))});
  let tracked=collectionKeys.size,done=[...collectionKeys].filter(key=>state.checked[key]).length;
  activeBundles().filter(isBundleEnabled).forEach(bundle=>{tracked+=bundle.required;done+=Math.min(bundle.required,bundleDone(bundle))});
  const percent=tracked?Math.round(done/tracked*100):0;$('#progressRing').style.setProperty('--progress-angle',`${percent*3.6}deg`);$('#progressRing strong').textContent=`${percent}%`;
  $('#progressText').textContent=done?`${done} of ${tracked} tracked entries completed.`:'No tracked items completed yet.';
}

document.addEventListener('change',event=>{
  const checkbox=event.target.closest('[data-check]');
  if(checkbox){
    state.checked[checkbox.dataset.check]=checkbox.checked;
    $$('[data-check]').filter(item=>item.dataset.check===checkbox.dataset.check).forEach(item=>{item.checked=checkbox.checked;item.closest('.bundle-item,.collection-item')?.classList.toggle('done',checkbox.checked)});
    saveState(true);
    if(checkbox.checked&&!reduceMotion.matches){const surface=checkbox.closest('.bundle-item,.collection-item,tr')||checkbox;surface.classList.remove('status-pulse');requestAnimationFrame(()=>surface.classList.add('status-pulse'));surface.addEventListener('animationend',()=>surface.classList.remove('status-pulse'),{once:true})}
    if($('#uncaughtOnly').checked&&checkbox.dataset.check.startsWith('fish:'))renderFish();
    if(checkbox.closest('[data-bundle-card]'))renderBundles();
    if(checkbox.closest('#collectionGrid'))renderCollections();renderTodayPriorities();
  }
  const remix=event.target.closest('[data-remixed-active]');if(remix){state.remixedActive[remix.dataset.remixedActive]=remix.checked;saveState(true);renderBundles();renderTodayPriorities()}
  const hearts=event.target.closest('[data-hearts]');if(hearts){state.hearts[hearts.dataset.hearts]=Number(hearts.value);saveState(true);renderVillagers()}
});

function formatRelativeDate(iso){
  if(!iso)return'never';const days=Math.floor((Date.now()-new Date(iso).getTime())/86400000);if(days<=0)return'today';if(days===1)return'yesterday';return`${days} days ago`;
}
async function renderStorageStatus(){
  const badges=[`<span class="storage-badge good">AUTOSAVED ${state.lastSavedAt?'TODAY':'READY'}</span>`];
  const backupAge=state.lastBackupAt?Math.floor((Date.now()-new Date(state.lastBackupAt).getTime())/86400000):Infinity;
  badges.push(`<span class="storage-badge ${backupAge>30?'warn':'good'}">BACKUP ${formatRelativeDate(state.lastBackupAt).toUpperCase()}</span>`);
  if(location.protocol==='file:')badges.push('<span class="storage-badge warn">OFFLINE INSTALL NEEDS HOSTING</span>');
  else if(navigator.storage?.persisted){const persisted=await navigator.storage.persisted();badges.push(`<span class="storage-badge ${persisted?'good':'warn'}">${persisted?'PROTECTED STORAGE':'STANDARD STORAGE'}</span>`)}
  if(state.lastSaveImportAt)badges.push(`<span class="storage-badge good">SAVE READ ${formatRelativeDate(state.lastSaveImportAt).toUpperCase()}</span>`);
  $('#storageStatus').innerHTML=badges.join('');
}

function activateProfile(id){
  if(!profileRegistry.items[id]||id===profileRegistry.active)return;
  saveState();profileRegistry.active=id;saveProfileRegistry();state=loadState(id);normalizeState();migrateProgress();syncSeasonBrand();syncProfileControls();syncGlobalControls();syncCropSettings();syncAccessControls();renderAll();toast(`${profileRegistry.items[id].name} opened`);
}
$('#profileSelect').addEventListener('change',event=>activateProfile(event.target.value));
$('#openSettings').addEventListener('click',()=>{syncProfileControls();syncAccessControls();$('#settingsDialog').showModal()});
$('#createProfile').addEventListener('click',()=>{
  const name=$('#profileNameInput').value.trim()||'New Farm',id=`farm-${Date.now().toString(36)}`;
  profileRegistry.items[id]={id,name};profileRegistry.active=id;saveProfileRegistry();state=freshState();localStorage.setItem(profileStorageKey(id),JSON.stringify(state));syncSeasonBrand();syncProfileControls();syncGlobalControls();syncCropSettings();syncAccessControls();renderAll();toast(`${name} created`);
});
$('#profileNameInput').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();$('#createProfile').click()}});
$('#renameProfile').addEventListener('click',()=>{
  const name=$('#profileNameInput').value.trim();if(!name){toast('Enter a farm name first');return}
  profileRegistry.items[profileRegistry.active].name=name;saveProfileRegistry();syncProfileControls();toast('Farm renamed');
});
$('#deleteProfile').addEventListener('click',()=>{
  const ids=Object.keys(profileRegistry.items);if(ids.length===1){toast('Keep at least one farm profile');return}
  const current=profileRegistry.items[profileRegistry.active];if(!confirm(`Delete ${current.name} and all of its browser-saved tracker progress?`))return;
  localStorage.removeItem(profileStorageKey(current.id));delete profileRegistry.items[current.id];profileRegistry.active=Object.keys(profileRegistry.items)[0];saveProfileRegistry();state=loadState();normalizeState();migrateProgress();syncSeasonBrand();syncProfileControls();syncGlobalControls();syncCropSettings();syncAccessControls();renderAll();toast(`${current.name} deleted`);
});
$$('[data-access]').forEach(input=>input.addEventListener('change',()=>{
  state.access[input.dataset.access]=input.checked;syncAccessControls();saveState();renderAll();renderGlobalSearch();
}));
$('#resetProgress').addEventListener('click',()=>{
  const name=profileRegistry.items[profileRegistry.active].name;
  if(confirm(`Erase all tracker progress, relationships, pins, bundle setup, and planner settings for ${name}? This cannot be undone unless you exported a backup.`)){
    const access={...state.access};state=freshState();state.access=access;normalizeState();syncSeasonBrand();syncGlobalControls();syncCropSettings();syncAccessControls();saveState();renderAll();$('#settingsDialog').close();toast(`${name} progress erased`);
  }
});

$('#exportProgress').addEventListener('click',()=>{
  state.lastBackupAt=new Date().toISOString();saveState();
  const profileName=profileRegistry.items[profileRegistry.active].name,payload={product:"Andrew's Stardew Almanac",version:4,profile:profileName,exportedAt:state.lastBackupAt,state},blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),link=document.createElement('a');
  link.href=URL.createObjectURL(blob);link.download=`andrews-stardew-almanac-${profileName.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'farm'}-${new Date().toISOString().slice(0,10)}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);toast('Portable backup exported');
});
$('#importProgress').addEventListener('click',()=>$('#importFile').click());
$('#importFile').addEventListener('change',async event=>{
  const file=event.target.files?.[0];if(!file)return;
  try{
    const parsed=JSON.parse(await file.text()),incoming=parsed.state||parsed;if(!incoming||typeof incoming!=='object'||!incoming.checked||typeof incoming.checked!=='object')throw new Error('Invalid backup');
    if(!confirm(`Replace the progress in ${profileRegistry.items[profileRegistry.active].name} with this backup?`))return;
    const base=freshState();state={...base,...incoming,checked:{...incoming.checked},remixedActive:{...(incoming.remixedActive||{})},importedRooms:{...(incoming.importedRooms||{})},hearts:{...(incoming.hearts||{})},ownedSeeds:{...(incoming.ownedSeeds||{})},pins:{...(incoming.pins||{})},access:{...base.access,...(incoming.access||{})},cropSettings:{...base.cropSettings,...(incoming.cropSettings||{})}};
    normalizeState();migrateProgress();syncSeasonBrand();syncGlobalControls();syncCropSettings();syncAccessControls();saveState();renderAll();toast('Backup imported');
  }catch(error){toast('That file is not a valid Almanac backup')}finally{event.target.value=''}
});

$('#protectStorage').addEventListener('click',async()=>{
  if(!navigator.storage?.persist){toast('Protected storage is not supported in this browser');return}
  const granted=await navigator.storage.persist();renderStorageStatus();toast(granted?'Local progress storage is now protected':'The browser kept its standard storage policy; export backups regularly');
});

function importMetric(label,count){return`<div class="import-metric"><strong>${count}</strong><span>${label}</span></div>`}
function showSaveImportSummary(result){
  const metrics=[['shipped',result.shipped.size],['fish caught',result.fish.size],['museum',result.artifacts.size+result.minerals.size],['recipes cooked',result.cooking.size],['achievements',result.achievements.size],['notes & scraps',result.secretNotes.size+result.journalScraps.size],['relationships',Object.keys(result.hearts).length],['completed rooms',result.completedRooms.size]];
  $('#saveImportSummary').innerHTML=`<div class="import-profile"><strong>${escapeHtml(result.profile.farmer)} · ${escapeHtml(result.profile.farm)} Farm</strong><span>${escapeHtml([result.profile.season,result.profile.day&&`Day ${result.profile.day}`,result.profile.year&&`Year ${result.profile.year}`,`Game ${result.profile.version}`].filter(Boolean).join(' · '))}</span></div><div class="import-metrics">${metrics.map(([label,count])=>importMetric(label,count)).join('')}</div><div class="import-caution">Only confirmed completion is added; this never unchecks manual progress. ${result.warnings.map(escapeHtml).join(' ')||'No compatibility warnings were detected.'} Letters and individual optional bundle item choices remain manual because save flags do not identify them reliably.</div>`;
  $('#saveImportDialog').showModal();
}
$('#importStardewSave').addEventListener('click',()=>$('#stardewSaveFile').click());
$('#stardewSaveFile').addEventListener('change',async event=>{
  const file=event.target.files?.[0];if(!file)return;
  try{pendingSaveImport=AlmanacSaveImport.parseSave(await file.text(),data);showSaveImportSummary(pendingSaveImport)}catch(error){toast(error.message||'That file could not be read as a Stardew save')}finally{event.target.value=''}
});

function markImportedGroup(group,names){
  const index=new Map(data.collections[group].map(item=>[itemName(item),item]));
  names.forEach(name=>{const item=index.get(name);if(item)state.checked[collectionKey(group,item)]=true});
}
$('#applySaveImport').addEventListener('click',event=>{
  event.preventDefault();if(!pendingSaveImport)return;
  markImportedGroup('shipped',pendingSaveImport.shipped);markImportedGroup('collectionFish',pendingSaveImport.fish);markImportedGroup('artifacts',pendingSaveImport.artifacts);markImportedGroup('minerals',pendingSaveImport.minerals);markImportedGroup('cooking',pendingSaveImport.cooking);markImportedGroup('achievements',pendingSaveImport.achievements);markImportedGroup('secretNotes',pendingSaveImport.secretNotes);markImportedGroup('journalScraps',pendingSaveImport.journalScraps);
  Object.entries(pendingSaveImport.hearts).forEach(([name,hearts])=>{state.hearts[name]=Math.max(Number(state.hearts[name])||0,hearts)});
  pendingSaveImport.completedRooms.forEach(room=>{state.importedRooms[room]=true});
  if(SEASONS.includes(pendingSaveImport.profile.season))state.season=pendingSaveImport.profile.season;if(pendingSaveImport.profile.day)state.day=Math.max(1,Math.min(28,pendingSaveImport.profile.day));
  state.lastSaveImportAt=new Date().toISOString();syncSeasonBrand();syncGlobalControls();saveState(true);renderAll();$('#saveImportDialog').close();pendingSaveImport=null;toast('Confirmed Stardew progress added');
});

window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;$('#installApp').hidden=false});
$('#installApp').addEventListener('click',async()=>{if(!installPrompt)return;installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$('#installApp').hidden=true});
window.addEventListener('appinstalled',()=>toast('Almanac installed for offline use'));
function showUpdateNotice(){$('#updateNotice').hidden=false}
$('#refreshApp').addEventListener('click',()=>location.reload());
if('serviceWorker'in navigator&&location.protocol.startsWith('http')){
  const hadController=Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register('service-worker.js').then(registration=>{
    registration.addEventListener('updatefound',()=>{
      const worker=registration.installing;worker?.addEventListener('statechange',()=>{if(worker.state==='activated'&&hadController)showUpdateNotice()});
    });
  }).catch(()=>{});
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(hadController)showUpdateNotice()});
}

function renderAll(){renderDashboard();renderCalendar();renderUniversalGiftGuide();renderVillagers();renderFish();renderBundles();renderCollections();renderTodayPriorities();renderPinnedGoals();renderDataPanel();calculateCrops();updateProgress();renderStorageStatus()}
function initializeBrandMotion(){
  const selector='#home .hero,#home .dashboard-grid > .panel,#home .priority-panel,#home .pinned-panel,#home .backup-panel,#home .data-panel,.view > .section-head,.view > .data-note,.view > .universal-gift-panel,.view > .filter-row,.view > .chip-row,.view > .collection-tabs,.view > .calendar-grid,.view > .table-wrap,.view > .bundle-grid,.view > .planner-grid,.view > .collection-grid,.view > .card-grid,.view > .detail-panel',targets=$$(selector);
  if(reduceMotion.matches||!('IntersectionObserver'in window)){targets.forEach(item=>item.classList.add('is-visible'));return}
  const revealObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('is-visible');revealObserver.unobserve(entry.target)}}),{threshold:0,rootMargin:'0px 0px -24px'});
  targets.forEach((item,index)=>{item.classList.add('brand-reveal');item.style.setProperty('--reveal-delay',`${Math.min(index%4,3)*45}ms`);revealObserver.observe(item)});
}

$$('.chip').forEach(button=>button.setAttribute('aria-pressed',button.classList.contains('active')?'true':'false'));
renderAll();initializeBrandMotion();routeFromHash();
if(storageRecovered)setTimeout(()=>toast('Saved progress was unreadable, so a fresh tracker was opened'),350);
saveState();
