/* Original 4/4 grooves. Each bar contains 16 subdivisions. */
(function(root){
const g={
rock:{name:'Classic rock',k:[0,8,10],s:[4,12],h:[0,2,4,6,8,10,12,14],swing:0,level:1},
blues:{name:'Blues shuffle',k:[0,8],s:[4,12],h:[0,2,4,6,8,10,12,14],swing:32,level:.9},
funk:{name:'Funk',k:[0,3,6,8,11,14],s:[4,12],h:[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15],ghost:[7,15],swing:0,level:.9},
jazz:{name:'Jazz swing',k:[0,4,8,12],s:[4,11,12],h:[0,4,6,8,12,14],swing:32,level:.5},
pop:{name:'Pop / straight',k:[0,6,8,14],s:[4,12],h:[0,2,4,6,8,10,12,14],open:[14],swing:0,level:.9},
ballad:{name:'Acoustic ballad',k:[0,8],s:[4,12],h:[0,4,8,12],swing:0,level:.55},
hardrock:{name:'Hard rock',k:[0,2,6,8,10,14],s:[4,12],h:[0,2,4,6,8,10,12,14],open:[6,14],swing:0,level:1},
punk:{name:'Punk rock',k:[0,2,4,6,8,10,12,14],s:[4,12],h:[0,2,4,6,8,10,12,14],swing:0,level:1},
metal:{name:'Metal / double kick',k:[0,1,2,3,6,7,8,9,10,11,14,15],s:[4,12],h:[0,2,4,6,8,10,12,14],swing:0,level:1},
halftime:{name:'Half-time rock',k:[0,6,10],s:[8],h:[0,2,4,6,8,10,12,14],swing:0,level:.85},
hiphop:{name:'Hip-hop / boom bap',k:[0,3,7,10],s:[4,12],h:[0,2,4,6,8,10,12,14,15],ghost:[11],swing:18,level:.85},
reggae:{name:'Reggae / one drop',k:[8],s:[8],h:[2,4,6,10,12,14],open:[14],swing:0,level:.75},
disco:{name:'Disco / four on floor',k:[0,4,8,12],s:[4,12],h:[0,2,4,6,8,10,12,14],open:[2,6,10,14],swing:0,level:.9},
house:{name:'House',k:[0,4,8,12],s:[4,12],h:[2,6,10,14],open:[2,6,10,14],swing:0,level:.9},
bossa:{name:'Bossa nova',k:[0,6,8,14],s:[3,6,10,12],h:[0,2,4,6,8,10,12,14],swing:0,level:.5},
latin:{name:'Latin / syncopated',k:[0,6,8,14],s:[0,3,6,10,12],h:[0,2,4,6,8,10,12,14],ghost:[7,15],swing:0,level:.7},
country:{name:'Country train beat',k:[0,8],s:[4,12],h:[0,2,4,6,8,10,12,14],ghost:[2,6,10,14],swing:12,level:.75},
shuffle:{name:'Texas shuffle',k:[0,4,8,12],s:[4,12],h:[0,2,4,6,8,10,12,14],ghost:[2,6,10,14],swing:33,level:.85}
};
if(typeof module!=='undefined'&&module.exports)module.exports=g;else root.DrumGrooves=g;
})(typeof globalThis!=='undefined'?globalThis:this);
