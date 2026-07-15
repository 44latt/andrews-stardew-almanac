const fs = require('fs');

const LETTERS_URL = 'https://stardewvalleywiki.com/Letters';
const OBJECTS_URL = 'https://raw.githubusercontent.com/MateusAquino/stardewids/main/dist/objects.json';
const ACHIEVEMENT_IDS = {
  '0':'Greenhorn','1':'Cowpoke','2':'Homesteader','3':'Millionaire','4':'Legend','5':'A Complete Collection',
  '6':'A New Friend','7':'Best Friends','9':'Beloved Farmer','11':'Cliques','12':'Networking','13':'Popular',
  '15':'Cook','16':'Sous Chef','17':'Gourmet Chef','18':'Moving Up','19':'Living Large','20':'D.I.Y.',
  '21':'Artisan','22':'Craft Master','24':'Fisherman','25':"Ol' Mariner",'26':'Master Angler','27':'Mother Catch',
  '28':'Treasure Trove','29':'Gofer','30':'A Big Help','31':'Polyculture','32':'Monoculture','34':'Full Shipment',
  '35':'Well-Read','36':'Two Thumbs Up','37':'Blue Ribbon','38':'An Unforgettable Soup','39':'Good Neighbors',
  '40':'A Distant Shore','41':'Danger In The Deep','42':'Infinite Power','44':'Perfection'
};

function decode(value) {
  return value
    .replace(/<br\s*\/?\s*>/gi, ' | ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&rsquo;/g, '’')
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function rowsFrom(section) {
  return [...section.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)]
    .map(match => [...match[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map(cell => cell[1]))
    .filter(cells => cells.length >= 2);
}

function sectionBetween(html, startId, endId) {
  const start = html.indexOf(`id="${startId}"`);
  const end = html.indexOf(`id="${endId}"`, start + 1);
  if (start < 0 || end < 0) throw new Error(`Could not find ${startId} → ${endId}`);
  return html.slice(start, end);
}

function uniqueLabels(records) {
  const counts = new Map();
  return records.map(record => {
    const count = (counts.get(record.name) || 0) + 1;
    counts.set(record.name, count);
    return count === 1 ? record : {...record, name: `${record.name} #${count}`};
  });
}

function parseLetters(html) {
  const standard = rowsFrom(sectionBetween(html, 'Standard_letters', 'Friendship_letters'))
    .slice(1)
    .map(cells => {
      const condition = decode(cells[0]);
      const sender = decode(cells[1]) || 'Town Notice';
      const reward = decode(cells[3] || '');
      return condition ? {name: `${sender} — ${condition}`, detail: reward || 'Mail archive entry', group: 'Standard'} : null;
    })
    .filter(Boolean);

  const friendship = [];
  rowsFrom(sectionBetween(html, 'Unique_letters', 'Repeatable_letters')).slice(1).forEach(cells => {
    const condition = decode(cells[0]);
    const sender = decode(cells[1]) || 'Friendship letter';
    const rewardCell = cells[3] || '';
    const rewards = [...rewardCell.matchAll(/<a[^>]*>([\s\S]*?)<\/a>/gi)]
      .map(match => decode(match[1]))
      .filter(value => /Recipe$/i.test(value));
    const heartLevels = condition.match(/\d+\+?/g) || [];
    if (rewards.length > 1) {
      rewards.forEach((reward, index) => friendship.push({
        name: `${sender} — ${heartLevels[index] || condition} hearts — ${reward.replace(/ Recipe$/i, '')}`,
        detail: reward,
        group: 'Friendship'
      }));
    } else {
      friendship.push({
        name: `${sender} — ${condition || 'friendship mail'}${rewards[0] ? ` — ${rewards[0].replace(/ Recipe$/i, '')}` : ''}`,
        detail: rewards[0] || decode(rewardCell) || 'Friendship or heart-event letter',
        group: 'Friendship'
      });
    }
  });

  return uniqueLabels([...standard, ...friendship]);
}

async function main() {
  const [lettersResponse, objectsResponse] = await Promise.all([fetch(LETTERS_URL), fetch(OBJECTS_URL)]);
  if (!lettersResponse.ok || !objectsResponse.ok) throw new Error('Reference download failed');
  const [lettersHtml, objects] = await Promise.all([lettersResponse.text(), objectsResponse.json()]);
  const letters = parseLetters(lettersHtml);
  const objectIdToName = Object.fromEntries(objects.map(item => [String(item.id), item.names?.['data-en-US']]).filter(([, name]) => name));

  const output = `/* Generated from the Stardew Valley Wiki Letters page and Stardew 1.6.15 object data.\n` +
    `   Regenerate with: npm run generate:reference */\n` +
    `data.collections.letters=${JSON.stringify(letters, null, 2)};\n` +
    `data.saveMaps={\n` +
    `  objectIdToName:${JSON.stringify(objectIdToName, null, 2)},\n` +
    `  achievementIds:${JSON.stringify(ACHIEVEMENT_IDS, null, 2)},\n` +
    `  objectOverrides:{\n` +
    `    "174":"Large Egg (white)","176":"Egg (white)","180":"Egg (brown)","182":"Large Egg (brown)",\n` +
    `    "108":"Strange Doll (yellow)","126":"Strange Doll (green)"\n` +
    `  }\n` +
    `};\n`;
  fs.writeFileSync('reference-data.js', output);
  console.log(`Generated ${letters.length} letter entries and ${Object.keys(objectIdToName).length} object mappings.`);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
