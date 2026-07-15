data.meta={
  gameVersion:'1.6.15',
  platformNote:'PC data baseline; console releases may display a 1.6.15.x patch number',
  dataReviewed:'July 2026'
};

const fishOverrides={
  'Pufferfish':[
    {seasons:['Summer'],time:'12pm–4pm',weather:'Sun',location:'Ocean',region:'Mainland'},
    {seasons:['All'],time:'12pm–4pm',weather:'Sun',location:'Ginger Island oceans',region:'Ginger Island'}
  ],
  'Tuna':[
    {seasons:['Summer','Winter'],time:'6am–7pm',weather:'Any',location:'Ocean',region:'Mainland'},
    {seasons:['All'],time:'6am–7pm',weather:'Any',location:'Ginger Island oceans',region:'Ginger Island'}
  ],
  'Octopus':[
    {seasons:['Summer'],time:'6am–1pm',weather:'Any',location:'Ocean',region:'Mainland'},
    {seasons:['All'],time:'6am–1pm',weather:'Any',location:'Ginger Island oceans',region:'Ginger Island'}
  ],
  'Super Cucumber':[
    {seasons:['Summer','Fall'],time:'6pm–2am',weather:'Any',location:'Ocean',region:'Mainland'},
    {seasons:['All'],time:'6pm–2am',weather:'Any',location:'Ginger Island oceans',region:'Ginger Island'}
  ],
  'Flounder':[
    {seasons:['Spring','Summer'],time:'6am–8pm',weather:'Any',location:'Ocean',region:'Mainland'},
    {seasons:['All'],time:'6am–8pm',weather:'Any',location:'Ginger Island oceans',region:'Ginger Island'}
  ],
  'Midnight Carp':[
    {seasons:['Fall','Winter'],time:'10pm–2am',weather:'Any',location:'Mountain Lake / Forest Pond',region:'Mainland'},
    {seasons:['All'],time:'10pm–2am',weather:'Any',location:'Ginger Island rivers',region:'Ginger Island'}
  ],
  'Tilapia':[
    {seasons:['Summer','Fall'],time:'6am–2pm',weather:'Any',location:'Ocean',region:'Mainland'},
    {seasons:['All'],time:'6am–2pm',weather:'Any',location:'Ginger Island rivers',region:'Ginger Island'}
  ]
};

function inferFishRegion(fish){
  if(fish.time==='Crab Pot') return 'Crab Pot';
  if(/Night Market/i.test(fish.location)) return 'Event';
  if(/Ginger Island|Pirate Cove|Volcano/i.test(fish.location)) return 'Ginger Island';
  if(/Mines|Sewers|Desert|Secret Woods|Witch|Mutant|Arrowhead|JojaMart|waterfall/i.test(fish.location)) return 'Special';
  return 'Mainland';
}

data.fish.forEach(fish=>{
  fish.conditions=fishOverrides[fish.name]||[{
    seasons:[...fish.season],
    time:fish.time,
    weather:fish.weather,
    location:fish.location,
    region:inferFishRegion(fish),
    eventLocked:/Night Market/i.test(fish.location)
  }];
});

data.collectionRules={
  shipped:'Counts only after the item is sold through the Farm Shipping Bin or a Mini-Shipping Bin.',
  collectionFish:'Counts only when caught with a fishing pole or Crab Pot. Purchases, forage, and monster drops do not count.',
  artifacts:'Counts after the artifact is donated to the Museum.',
  minerals:'Counts after the mineral is donated to the Museum.',
  cooking:'Counts after the recipe is cooked at least once.',
  achievements:'Tracks the in-game and platform achievement list supported by Stardew Valley 1.6.15.',
  letters:'Most received mail is archived in the game. Some notices and repeatable gift letters are not recorded.',
  secretNotes:'Counts after the note is found and read.',
  journalScraps:'Counts after the scrap is found and read on Ginger Island.',
  stardrops:'A custom Almanac checklist rather than a separate in-game Collections tab.'
};

data.cropAvailability={
  'Garlic':{minYear:2,source:'Pierre’s General Store beginning in Year 2'},
  'Artichoke':{minYear:2,source:'Pierre’s General Store beginning in Year 2'},
  'Red Cabbage':{minYear:2,source:'Pierre’s General Store beginning in Year 2; occasionally available earlier from the Traveling Cart'},
  'Strawberry':{season:'Spring',availableDay:13,source:'Egg Festival on Spring 13'},
  'Rhubarb':{unlock:'Desert',source:'Oasis after repairing the bus'},
  'Starfruit':{unlock:'Desert',source:'Oasis after repairing the bus'},
  'Beet':{unlock:'Desert',source:'Oasis after repairing the bus'},
  'Coffee Bean':{unlock:'Special source',source:'Traveling Cart or Dust Sprite drop'},
  'Sweet Gem Berry':{unlock:'Special source',source:'Rare Seed from the Traveling Cart'},
  'Ancient Fruit':{unlock:'Crafted seed',source:'Crafted from the Ancient Seed recipe or produced in a Seed Maker'},
  'Cactus Fruit':{unlock:'Desert',source:'Oasis; grows indoors or on Ginger Island'},
  'Fiber':{unlock:'Crafted seed',source:'Fiber Seeds recipe from Linus’s Community Cleanup order'},
  'Pineapple':{unlock:'Ginger Island',source:'Island Trader, Golden Coconuts, or monster drops'},
  'Qi Fruit':{unlock:'Qi order',source:'Qi Beans during Qi’s Crop special order'},
  'Taro Root':{unlock:'Ginger Island',source:'Taro Tubers found or traded on Ginger Island'},
  'Tea Leaves':{unlock:'Crafted seed',source:'Tea Sapling recipe after Caroline’s two-heart event'},
  'Carrot':{unlock:'Found seed',source:'Carrot Seeds found during Spring'},
  'Summer Squash':{unlock:'Found seed',source:'Summer Squash Seeds found during Summer'},
  'Broccoli':{unlock:'Found seed',source:'Broccoli Seeds found during Fall'},
  'Powdermelon':{unlock:'Found seed',source:'Powdermelon Seeds found during Winter'}
};

data.cropTypes={
  flowers:['Blue Jazz','Poppy','Summer Spangle','Sunflower','Fairy Rose','Tulip'],
  vegetables:['Amaranth','Artichoke','Beet','Bok Choy','Broccoli','Cauliflower','Corn','Eggplant','Garlic','Green Bean','Hops','Kale','Parsnip','Potato','Pumpkin','Radish','Red Cabbage','Summer Squash','Taro Root','Tea Leaves','Tomato','Unmilled Rice','Wheat','Yam'],
  unprocessable:['Coffee Bean','Fiber','Sweet Gem Berry']
};

Object.values(data.crops).flat().forEach(crop=>{
  if(crop.name==='Tea Leaves'){
    crop.grow=20;
    crop.note='Matures in 20 days, then produces on days 22–28 in Spring, Summer, and Fall; Winter production requires an indoor location.';
  }
  if(crop.name==='Unmilled Rice')crop.note='Takes 6 days near water instead of 8; use the paddy option to model irrigation.';
  if(crop.name==='Taro Root')crop.note='Takes 7 days near water instead of 10; use the paddy option to model irrigation.';
});

data.processingOverrides={
  'Coffee Bean':{name:'Coffee',units:5,value:150},
  'Hops':{name:'Pale Ale',units:1,value:300},
  'Tea Leaves':{name:'Green Tea',units:1,value:100},
  'Wheat':{name:'Beer',units:1,value:200}
};

data.sources=[
  {label:'Collections',url:'https://stardewvalleywiki.com/Collections'},
  {label:'Fish',url:'https://stardewvalleywiki.com/Fish'},
  {label:'Bundles',url:'https://stardewvalleywiki.com/Bundles'},
  {label:'Crops',url:'https://stardewvalleywiki.com/Crops'},
  {label:'Letters',url:'https://stardewvalleywiki.com/Letters'},
  {label:'Achievements',url:'https://stardewvalleywiki.com/Modding:Achievement_data'},
  {label:'Save format',url:'https://stardewvalleywiki.com/Saves'}
];
