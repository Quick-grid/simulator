import {readFileSync,writeFileSync} from 'node:fs';
const s=JSON.parse(readFileSync('.harness/logs/phase-4-7-1/summary.json','utf8'));
const rows=[['Vazia',s.empty],['V1',s.v1],['V2 histórica',s.historical]];
let svg='<svg xmlns="http://www.w3.org/2000/svg" width="960" height="334" viewBox="0 0 960 334" role="img" aria-labelledby="title desc"><title id="title">Distribuição dos intervalos RAF</title><desc id="desc">Em todos os controles o p95 é 16,8 ms. O grupo acima de 16,7 ms contém cerca de 8 a 9% das amostras.</desc><rect width="960" height="334" rx="12" fill="#f5f7fa"/><g font-family="Segoe UI, sans-serif" fill="#122641">';
function label(x,y,t,size=16,weight=400,color='#122641'){svg+='<text x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+weight+'" fill="'+color+'">'+t+'</text>'}
label(28,38,'Distribuição dos intervalos RAF',24,650);
label(28,64,'Chrome visível   /   três janelas por cenário   /   revisão 643156c9',15);
const colors=['#bed6e4','#1f5576','#b94826'];
for(const [i,[name,data]] of rows.entries()){
 const y=93+i*57;label(28,y+24,name,17,600);
 const bins=[0,0,0];
 for(const [t,n] of Object.entries(data.hist))bins[Number(t)<16.7?0:Number(t)===16.7?1:2]+=n;
 let x=160;
 for(const [j,n] of bins.entries()){
  const w=685*n/data.raf.n;
  svg+='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="36" fill="'+colors[j]+'"/>';
  label(x+8,y+24,(100*n/data.raf.n).toFixed(1).replace('.',',')+'%',14,600,j?'white':'#122641');x+=w;
 }
 label(864,y+24,'n = '+data.raf.n,15);
}
for(const [i,t] of ['Abaixo de 16,7 ms','Em 16,7 ms','Acima de 16,7 ms'].entries()){
 const x=28+i*245;svg+='<rect x="'+x+'" y="269" width="15" height="15" fill="'+colors[i]+'"/>';label(x+23,282,t,15);
}
label(28,313,'Agrupamento visual em décimos de ms. Os percentis usam os intervalos originais.',14);
writeFileSync('docs/gt3_physics_v3_raf_distribution.svg',svg+'</g></svg>\n');
