(function(global){
  const normalize=value=>String(value||'')
    .normalize('NFKD')
    .replace(/[’‘]/g,"'")
    .replace(/\s*\(any\)\s*/gi,'')
    .replace(/\s+/g,' ')
    .trim()
    .toLowerCase();

  const directChildren=(node,name)=>[...(node?.children||[])].filter(child=>child.localName===name);
  const firstChild=(node,name)=>directChildren(node,name)[0]||null;
  const text=node=>node?.textContent?.trim()||'';
  const numberValue=node=>Number(text(node))||0;
  const cleanItemId=value=>String(value||'').replace(/^\(O\)/,'').trim();

  function findPlayer(document){
    const root=document.documentElement;
    return firstChild(root,'player')||document.querySelector('player');
  }

  function dictionary(section){
    return directChildren(section,'item').map(item=>{
      const key=firstChild(item,'key');
      const value=firstChild(item,'value');
      return {key:text(key),value,raw:item};
    });
  }

  function indexCollection(items){
    return new Map(items.map(item=>[normalize(typeof item==='string'?item:item.name),typeof item==='string'?item:item.name]));
  }

  function findName(index,value){
    const normalized=normalize(value);
    return index.get(normalized)||index.get(normalized.replace(/^the /,''))||null;
  }

  function objectName(data,id){
    const clean=cleanItemId(id);
    return data.saveMaps?.objectOverrides?.[clean]||data.saveMaps?.objectIdToName?.[clean]||clean;
  }

  function parseSave(xmlText,data){
    if(typeof DOMParser==='undefined') throw new Error('This browser cannot read XML save files.');
    const document=new DOMParser().parseFromString(xmlText,'application/xml');
    if(document.querySelector('parsererror')||!document.documentElement) throw new Error('The selected file is not a readable Stardew Valley XML save.');
    const player=findPlayer(document);
    if(!player) throw new Error('This does not appear to be a full Stardew Valley save file. Select the file named like your farm, not SaveGameInfo.');

    const getPlayer=name=>text(firstChild(player,name));
    const getRoot=name=>text(firstChild(document.documentElement,name));
    const profile={
      farmer:getPlayer('name')||'Unknown farmer',
      farm:getRoot('farmName')||getPlayer('farmName')||'Unknown farm',
      version:getRoot('gameVersion')||'Unknown version',
      year:Number(getRoot('year'))||null,
      season:getRoot('currentSeason')||null,
      day:Number(getRoot('dayOfMonth'))||null
    };

    const results={
      profile,
      shipped:new Set(),fish:new Set(),artifacts:new Set(),minerals:new Set(),cooking:new Set(),achievements:new Set(),
      secretNotes:new Set(),journalScraps:new Set(),completedRooms:new Set(),hearts:{},unmatched:{objects:0,fish:0,museum:0,recipes:0},
      warnings:[]
    };
    const shippedIndex=indexCollection(data.collections.shipped);
    const fishIndex=indexCollection(data.collections.collectionFish);
    const artifactIndex=indexCollection(data.collections.artifacts);
    const mineralIndex=indexCollection(data.collections.minerals);
    const cookingIndex=indexCollection(data.collections.cooking);
    const achievementIndex=indexCollection(data.collections.achievements);

    const basicShipped=firstChild(player,'basicShipped');
    dictionary(basicShipped).forEach(entry=>{
      if(numberValue(entry.value)<=0) return;
      const name=findName(shippedIndex,objectName(data,entry.key));
      if(name) results.shipped.add(name); else results.unmatched.objects++;
    });

    const fishCaught=firstChild(player,'fishCaught');
    dictionary(fishCaught).forEach(entry=>{
      const values=[...entry.value.querySelectorAll('int')].map(numberValue);
      if(!values.some(value=>value>0)) return;
      const name=findName(fishIndex,objectName(data,entry.key));
      if(name) results.fish.add(name); else results.unmatched.fish++;
    });

    const museumIds=new Set();
    document.querySelectorAll('museumPieces item value int').forEach(node=>museumIds.add(cleanItemId(text(node))));
    museumIds.forEach(id=>{
      const object=objectName(data,id);
      const artifact=findName(artifactIndex,object);
      const mineral=findName(mineralIndex,object);
      if(artifact) results.artifacts.add(artifact);
      else if(mineral) results.minerals.add(mineral);
      else results.unmatched.museum++;
    });

    const recipeSections=[firstChild(player,'recipesCooked'),firstChild(player,'cookingRecipes')].filter(Boolean);
    recipeSections.forEach(section=>dictionary(section).forEach(entry=>{
      if(entry.value&&numberValue(entry.value)<=0) return;
      const name=findName(cookingIndex,entry.key);
      if(name) results.cooking.add(name); else results.unmatched.recipes++;
    }));

    const achievementSection=firstChild(player,'achievements');
    if(achievementSection){
      [...achievementSection.children].forEach(node=>{
        const value=text(node);
        const mapped=data.saveMaps?.achievementIds?.[value]||value;
        const name=findName(achievementIndex,mapped);
        if(name) results.achievements.add(name);
      });
    }

    const notesSection=firstChild(player,'secretNotesSeen');
    if(notesSection){
      notesSection.querySelectorAll('int').forEach(node=>{
        const id=Number(text(node));
        if(id>=1&&id<=27) results.secretNotes.add(`Secret Note #${id}`);
        if(id>=1001&&id<=1011) results.journalScraps.add(`Journal Scrap #${id-1000}`);
      });
    }

    const friendshipSection=firstChild(player,'friendshipData')||firstChild(player,'friendships');
    dictionary(friendshipSection).forEach(entry=>{
      const pointsNode=entry.value.querySelector('Points, points');
      const points=pointsNode?numberValue(pointsNode):numberValue(entry.value);
      if(entry.key&&points>=0) results.hearts[entry.key]=Math.max(0,Math.min(14,Math.floor(points/250)));
    });

    const mail=new Set();
    const mailSection=firstChild(player,'mailReceived');
    mailSection?.querySelectorAll('string').forEach(node=>mail.add(text(node).toLowerCase()));
    const hasMail=fragment=>[...mail].some(value=>value.includes(fragment.toLowerCase()));
    const rooms={
      'Crafts Room':'cccraftsroom','Pantry':'ccpantry','Fish Tank':'ccfishtank',
      'Boiler Room':'ccboilerroom','Bulletin Board':'ccbulletin','Vault':'ccvault'
    };
    if(hasMail('cciscomplete')) Object.keys(rooms).forEach(room=>results.completedRooms.add(room));
    else Object.entries(rooms).forEach(([room,flag])=>{if(hasMail(flag)) results.completedRooms.add(room)});

    if(profile.version&&profile.version!=='Unknown version'&&!profile.version.startsWith('1.6')) results.warnings.push(`This save reports Stardew Valley ${profile.version}; some newer checklist entries may remain manual.`);
    if(results.unmatched.objects+results.unmatched.fish+results.unmatched.museum>0) results.warnings.push('Modded or unrecognized item IDs were ignored instead of guessing.');
    return results;
  }

  global.AlmanacSaveImport={parseSave,normalize};
})(window);
