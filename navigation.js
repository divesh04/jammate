'use strict';
// Only link destinations are synchronized; switching modes stops the previous audio session.
(()=>{const field=document.getElementById('jjTempo')||document.getElementById('vaeTempo');if(!field)return;function sync(){const bpm=Math.max(35,Math.min(200,Math.round(Number(field.value)||100)));for(const [id,path] of [['jjazzLink','jjazz.html'],['vaeLink','vae.html']]){const a=document.getElementById(id);if(a)a.href='./'+path+'?bpm='+bpm;}}field.addEventListener('input',sync);field.addEventListener('change',sync);sync();})();
