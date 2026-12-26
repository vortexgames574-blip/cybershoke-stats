import fs from 'node:fs';
import {addPlayerExtras,packSnapshot} from './player-extras.js';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const dest='docs/data/stats.json',snapshot=read(dest);
const demos=new Map(),pending=[];
for(const m of snapshot.allMatches){
 const id=String(m.matchId);
 if(!/^\d+$/.test(id))throw Error('Некорректный ID матча');
 const file='data/matches/'+id+'_awpy.json';
 if(fs.existsSync(file))demos.set(id,read(file));
 if(!m.maps.length||m.maps.some(a=>!a.players.some(p=>p.kills>0)))pending.push(id);
}
if(pending.length)throw Error('Проверьте матчи с пустыми картами: '+pending.join(', '));
const fresh=fs.readdirSync('data/matches').filter(f=>/^\d+\.json$/.test(f)&&!snapshot.allMatches.some(m=>String(m.matchId)===f.slice(0,-5)));
if(fresh.length)throw Error('Сначала выполните npm run build. В сводке отсутствуют: '+fresh.join(', '));
const count=addPlayerExtras(snapshot,demos);
const temp=dest+'.new';
fs.writeFileSync(temp,JSON.stringify(snapshot,null,2)+'\n',{flag:'wx'});
fs.renameSync(temp,dest);
packSnapshot(snapshot);
console.log('Готово. Матчей:',snapshot.allMatches.length,'Профилей с учётом турниров:',count);
