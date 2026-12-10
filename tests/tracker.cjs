const path=require('path'),WEB=path.join(__dirname,'../web/'),O=path.join(__dirname,'out/');require('fs').mkdirSync(O,{recursive:true});
// synthetic stick figure, real-pixel space 640x800
const T=require(WEB+'tracker.js');const W=640,H=800,rad=Math.PI/180;
const pt=(o,a,l)=>({x:o.x+Math.cos(a*rad)*l,y:o.y+Math.sin(a*rad)*l});
function fig(hip,torso,thigh,shin,uarm,farm,opt={}){const p=Array.from({length:33},()=>({x:hip.x,y:hip.y}));const sh=pt(hip,torso,160),kn=pt(hip,thigh,130),an=pt(kn,shin,130);[0,1].forEach(i=>{const s=i?1:-1,d=opt.w?s*opt.w:s*4;const S={x:sh.x+d,y:sh.y},ua=Array.isArray(uarm)?uarm[i]:uarm,fa=Array.isArray(farm)?farm[i]:farm;const m=opt.mirror&&i===0?a=>180-a:a=>a;const E=pt(S,m(ua),85),Wr=pt(E,m(fa),80);p[11+i]=S;p[13+i]=E;p[15+i]=Wr;p[23+i]={x:hip.x+d*.6,y:hip.y};p[25+i]={x:kn.x+d*.6,y:kn.y};p[27+i]={x:an.x+d*.6+(opt.feet||0)*s,y:an.y}});return p.map(q=>({x:q.x/W,y:q.y/H,visibility:1}))}
// deg: 0=right, 90=down, 180=left, 270=up.   t: 0=start .. 1=far
const mix=(a,b,t)=>a+(b-a)*t;const M={
squat:t=>fig({x:320,y:mix(400,500,t)},mix(270,290,t),mix(90,10,t),mix(90,105,t),90,90),
lunge:t=>fig({x:320,y:mix(400,480,t)},270,mix(90,15,t),90,90,90),
pushup:t=>fig({x:300,y:600},mix(335,350,t),165,165,mix(90,20,t)+0,mix(90,130,t)),
curl:t=>fig({x:320,y:400},270,90,90,90,mix(88,-60,t),{w:45}),
press:t=>fig({x:320,y:400},270,90,90,mix(30,-80,t),mix(-85,-88,t),{w:45,mirror:1}),
lateral:t=>fig({x:320,y:400},270,90,90,mix(82,3,t),mix(82,3,t),{w:45,mirror:1}),
hinge:t=>fig({x:320,y:420},mix(270,350,t),mix(90,75,t),90,90,90),
bridge:t=>fig({x:320,y:mix(620,560,t)},mix(180,160,t),mix(-50,-12,t),80,0,0),
situp:t=>fig({x:320,y:620},mix(180,262,t),-55,60,-20,-20),
pullup:t=>fig({x:320,y:mix(520,420,t)},270,90,90,mix(-88,30,t),mix(-88,-95,t),{w:45,mirror:1}),
row:t=>fig({x:320,y:430},mix(330,333,t),95,90,mix(90,150,t),mix(90,60,t)),
extend:t=>fig({x:320,y:400},270,90,90,275,mix(20,-80,t)+0),
bench:t=>fig({x:420,y:500},182,20,90,mix(270,330,t),mix(270,225,t)),
dip:t=>fig({x:320,y:mix(430,490,t)},270,10,80,mix(100,170,t),mix(90,90,t)),
kick:t=>fig({x:420,y:450},195,mix(95,0,t),mix(0,0,t),90,90),
legraise:t=>fig({x:320,y:600},180,mix(2,-75,t),mix(2,-75,t),0,0),
jack:t=>fig({x:320,y:400},270,90,90,mix(80,-60,t),mix(80,-70,t),{w:45,mirror:1,feet:mix(0,75,t)})};
let bad=0;const run=(id,reps,o={})=>{const c=new T.Counter(id,o);let now=0;const f=o.fps||30,per=o.per||2.2;for(let i=0;i<reps*per*f+f*.6;i++){now+=1000/f;const ph=Math.min(i/f/per,reps);const t=(1-Math.cos(ph*2*Math.PI))/2*(o.depth||1);const pts=(o.fig||M[id])(t).map(q=>({...q,x:q.x+(Math.random()-.5)*.008,y:q.y+(Math.random()-.5)*.006}));c.update(pts,W,H,now)}return c};
for(const id in M){const full=[run(id,10).reps,run(id,10,{fps:12}).reps,run(id,10,{per:1.1}).reps],part=run(id,10,{depth:.3}).reps;const ok=full.every(x=>x===10)&&part===0;if(!ok)bad++;console.log(ok?'PASS':'FAIL',id,'10 reps ->',full.join('/'),'| tiny movements ->',part)}
// cross-talk: doing another move must not count
for(const [rule,move] of [['squat','curl'],['squat','hinge'],['curl','squat'],['pushup','curl'],['pushup','press'],['press','curl'],['situp','squat'],['bridge','squat'],['lateral','squat'],['hinge','curl'],['pullup','curl'],['squat','pushup']]){const n=run(rule,10,{fig:M[move]}).reps;console.log(n?'FAIL':'PASS',`${rule} counter while doing ${move}:`,n);if(n)bad++}
// alternating curls: 5 each arm
{const c=new T.Counter('curl',{alternate:true});let now=0;for(let i=0;i<300*2;i++){now+=33;const k=Math.floor(i/60),t=(1-Math.cos(i%60/60*2*Math.PI))/2,a=k%2?[88,mix(88,-60,t)]:[mix(88,-60,t),88];c.update(fig({x:320,y:400},270,90,90,90,a,{w:45}),W,H,now)}console.log(c.reps===10?'PASS':'FAIL','alternating curls 10 ->',c.reps);if(c.reps!==10)bad++}
{const c=new T.Counter('plank');let now=0;for(let i=0;i<300;i++){now+=33.34;c.update(fig({x:300,y:600},345,165,165,90,0),W,H,now)}for(let i=0;i<150;i++){now+=33.34;c.update(M.squat(0),W,H,now)}const s=c.held/1000;console.log(Math.abs(s-10)<.3?'PASS':'FAIL','plank 10s then standing 5s ->',s.toFixed(1));if(Math.abs(s-10)>=.3)bad++}
console.log(bad?bad+' FAILED':'ALL TRACKER TESTS PASS');if(bad)process.exit(1)
