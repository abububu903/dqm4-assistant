const fs=require('fs');const path=require('path');const vm=require('vm');
const OUT=path.join(__dirname,'sprites');fs.mkdirSync(OUT,{recursive:true});
async function pool(items,size,fn){let i=0;async function w(){while(i<items.length){const k=i++;for(let a=0;a<3;a++){try{await fn(items[k]);break}catch(e){if(a===2)throw e;await new Promise(r=>setTimeout(r,500*(a+1)))}}}}await Promise.all(Array.from({length:size},w))}
(async()=>{
 const s=await (await fetch('https://dev.metalkid.info/api/v1/DQM4/Lookup/Monsters?language=ZH-CN')).text();
 const sb={window:{}};vm.runInNewContext(s,sb);const arr=sb.window[Object.keys(sb.window)[0]];
 const real=arr.filter(x=>x.num!=null&&x.i);
 console.log('sprites',real.length);
 await pool(real,12,async m=>{
  const f=path.join(OUT,m.i+'-thumb.png');
  if(fs.existsSync(f)&&fs.statSync(f).size>1000)return;
  const r=await fetch(`https://dev.metalkid.info/images/DQM4/Sprites/${m.i}-thumb.png`);
  if(!r.ok)throw new Error(`${r.status} ${m.i}`);
  const b=Buffer.from(await r.arrayBuffer());
  if(b.length<1000||b.subarray(1,4).toString()!=='PNG')throw new Error('bad png '+m.i);
  fs.writeFileSync(f,b);
 });
 console.log('SPRITES DONE');
})().catch(e=>{console.error(e);process.exit(1)});
