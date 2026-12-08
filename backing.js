/* Original percussion arrangements. No pitch or chord inference. */
(function(root){
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const styles={auto:'Adaptive',minimal:'Minimal',acoustic:'Acoustic',rock:'Rock / pop',funk:'Funk / Latin',electronic:'Electronic',drums:'Drums only'};
function choose(groove,bpm,features={}){
 const density=Number.isFinite(features?.density)?features.density:1.5,sync=Number.isFinite(features?.sync)?features.sync:.3;
 if(density>2.6)return {style:'minimal',reason:'Dense guitar rhythm; leave space'};
 if(['ballad','jazz','country','bossa','blues','shuffle'].includes(groove)||bpm<75)return {style:'acoustic',reason:'Light acoustic texture'};
 if(['house','disco','hiphop'].includes(groove))return {style:'electronic',reason:'Regular pulse and electronic groove'};
 if(['funk','latin','reggae'].includes(groove)||sync>.48)return {style:'funk',reason:'Syncopated guitar accents'};
 return {style:'rock',reason:'Balanced backbeat and phrase accents'};
}
function events(style,bar,step,intensity=.55){
 if(style==='drums')return [];
 const v=clamp(Number(intensity)||0,0,1),out=[],add=(voice,gain)=>{if(v>0)out.push({voice,gain:gain*v});};
 const phrase=bar%8,fill=phrase===3||phrase===7;
 // Alternate sparse and fuller sections without changing the pulse.
 const full=phrase>=4,scale=full?1:.75;
 if(style==='minimal'){if(step===6||step===14)add('shaker',.12*scale);}
 if(style==='acoustic'){if(step%4===2)add('shaker',.20*scale);if(full&&step===12)add('rim',.12);}
 if(style==='rock'){if(step%4===2)add('tambourine',.18*scale);if(full&&(step===4||step===12))add('clap',.16);}
 if(style==='funk'){if([2,5,10,13].includes(step))add('shaker',.19*scale);if(full&&[3,11].includes(step))add('rim',.18);}
 if(style==='electronic'){if(step%4===2)add('shaker',.17*scale);if(step===4||step===12)add('clap',.22*scale);}
 if(style!=='minimal'&&fill&&[13,15].includes(step))add('fill',step===15?.22:.14);
 if(style!=='minimal'&&phrase===0&&bar>0&&step===0)add('crash',.19);
 return out;
}
const api={styles,choose,events};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BackingArrangement=api;
})(typeof globalThis!=='undefined'?globalThis:this);
