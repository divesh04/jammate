/* Local CC0 samples committed with their original license records. */
(function(root){
const banks={keys:{folder:'vcsl-fm-piano',notes:[52,60,64,72]},arp:{folder:'vcsl-concert-harp',notes:[55,62,69,76]},vibes:{folder:'vcsl-vibraphone',notes:[53,60,67,74]},pizz:{folder:'vsco2-pizzicato-strings',notes:[55,62,69,76]}};
class SampleBank{
 constructor(){this.buffers={};this.loading=null;}
 load(ctx){if(this.loading)return this.loading;this.loading=Promise.all(Object.entries(banks).flatMap(([voice,b])=>b.notes.map(async midi=>{try{const response=await fetch('./sounds/'+b.folder+'/'+midi+'.mp3');if(!response.ok)throw Error('sample missing');const buffer=await ctx.decodeAudioData(await response.arrayBuffer());(this.buffers[voice]??=[]).push({midi,buffer});}catch{}}))).then(()=>Object.keys(this.buffers));return this.loading;}
 nearest(voice,midi){const a=this.buffers[voice];if(!a?.length)return null;const best=a.reduce((x,y)=>Math.abs(x.midi-midi)<=Math.abs(y.midi-midi)?x:y);return {buffer:best.buffer,rate:2**((midi-best.midi)/12)};}
}
const api={SampleBank,banks};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SampleBank=SampleBank;
})(typeof globalThis!=='undefined'?globalThis:this);
