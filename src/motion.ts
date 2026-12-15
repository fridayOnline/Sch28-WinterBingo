export const glyphs:Record<string,string[]>={
'0':['01110','11011','11011','11011','11011','11011','01110'],
'1':['00100','01100','00100','00100','00100','00100','01110'],
'2':['01110','11011','00011','00110','01100','11000','11111'],
'3':['11110','00011','00011','01110','00011','00011','11110'],
'4':['11011','11011','11011','11111','00011','00011','00011'],
'5':['11111','11000','11000','11110','00011','11011','01110'],
'6':['01110','11011','11000','11110','11011','11011','01110'],
'7':['11111','00011','00110','00110','01100','01100','01100'],
'8':['01110','11011','11011','01110','11011','11011','01110'],
'9':['01110','11011','11011','01111','00011','11011','01110'],
'%':['1100001','1100011','0000110','0001100','0011000','0110110','1100110']}
export type V=[number,number,number]

export type EventKind='place'|'fall'|'rest'|'wave'|'snow'|'cheer'|'rare'
export type MotionEvent={kind:EventKind,seq:number,manual?:boolean}
export type Carry='block'|'seasonal'|null
type Role='ladder'|'bar'|'delivery'|'builder'
type Pose='idle'|'walk'|'carry'|'climb'|'place'|'rest'|'wave'|'cheer'|'fall'|'dance'
type Step={target?:V|((progress:number)=>V),pose:Pose,carry:Carry,seconds?:number,yaw?:number|((progress:number)=>number),blocked?:number,exact?:boolean}
export type Actor={id:number,position:V,yaw:number,pose:Pose,poseTime:number,carry:Carry,role:Role|null,nextRole:number,steps:Step[],interrupt:Step[],pending:EventKind[],phase:number,drop:V|null,station:number|null,taskStartedAt:number,nextEventAt:number,steer:number,roleCounts:Record<Role,number>}
export type Simulation={actors:Actor[],seen:number,ladderOwner:number|null,time:number,roleStartedAt:Record<Role,number>,stationReadyAt:number[]}
const roles:Role[]=['ladder','bar','delivery','builder']
const stations:Role[]=['ladder','bar','delivery','builder','builder','delivery','builder']
const count=(p:number)=>Math.min(6,2+Math.floor(p/25))
export const CLEARANCE=.87
export function ladderFor(progress:number){
 const s=String(Math.round(progress)),unit=s.length>2?.44:.62
 const col=glyphs[s[0]][0].indexOf('1')
 const top:V=[-7.6+col*unit,6.5*unit,unit*.75+.055]
 const foot:V=[top[0]-.98,0,top[2]+1.18]
 return {top,foot,unit,col}
}
const copy=(a:V):V=>[...a]
const ground=(x:number,z:number):V=>[x,0,z]
const distance=(a:V,b:V)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const barX=(p:number)=>-8.15+Math.min(39,Math.floor(p/2.5))*.416
function actorFor(sim:Simulation,id:number,progress:number):Actor{
 const l=ladderFor(progress)
 const initial:V[]=[copy(l.foot),ground(barX(progress)-.8,4.45),ground(8.65,3.15),ground(-2.7,2.9),ground(1.8,3.1),ground(6.0,3.4)]
 const alternatives=[initial[id],...Array.from({length:7},(_,i)=>ground(-8+i*2.6,3.3)),...Array.from({length:7},(_,i)=>ground(-8+i*2.6,4.5))]
 const position=alternatives.find(v=>sim.actors.every(a=>distance(a.position,v)>=CLEARANCE+.18)&&(!sim.actors.length||distance(l.foot,v)>CLEARANCE))??initial[id]
 return {id,position:copy(position),yaw:Math.PI,pose:'idle',poseTime:0,carry:null,role:null,nextRole:id%4,steps:[],interrupt:[],pending:[],phase:id*.8,drop:null,station:null,taskStartedAt:0,nextEventAt:sim.time+2+id*.3,steer:0,roleCounts:{ladder:0,bar:0,delivery:0,builder:0}}
}
export function createSimulation(progress:number):Simulation{
 const sim:Simulation={actors:[],seen:0,ladderOwner:null,time:0,roleStartedAt:{ladder:-99,bar:-99,delivery:-99,builder:-99},stationReadyAt:stations.map(()=>0)}
 for(let i=0;i<count(progress);i++){const a=actorFor(sim,i,progress);sim.actors.push(a);assign(sim,a,progress)}
 return sim
}
const move=(target:Step['target'],carry:Carry=null,pose:Pose=carry?'carry':'walk',yaw?:Step['yaw'],exact=false):Step=>({target,pose,carry,yaw,exact})
const hold=(pose:Pose,seconds:number,carry:Carry=null,yaw?:Step['yaw']):Step=>({pose,seconds,carry,yaw})
// All ground jobs use their own reserved endpoints. Steering below handles shared crossing paths.
const ladderAngle=(p:number)=>{const {top,foot}=ladderFor(p);return Math.atan2(top[0]-foot[0],top[2]-foot[2])}
function release(sim:Simulation,a:Actor){
 if(a.station!==null)sim.stationReadyAt[a.station]=sim.time+1
 if(sim.ladderOwner===a.id)sim.ladderOwner=null
 a.role=null;a.station=null
}
function assign(sim:Simulation,a:Actor,p:number){
 const ladderNext=sim.actors.reduce((best,other)=>other.roleCounts.ladder<best.roleCounts.ladder?other:best,a)
 const barNext=sim.actors.reduce((best,other)=>other.roleCounts.bar<best.roleCounts.bar?other:best,a)
 const available=stations.map((role,i)=>({role,i,delay:Math.max(0,sim.stationReadyAt[i]-sim.time,sim.roleStartedAt[role]+1-sim.time)})).filter(s=>!sim.actors.some(other=>other!==a&&other.station===s.i))
 const preferred=available.filter(s=>(s.role!=='ladder'||ladderNext===a)&&(s.role!=='bar'||barNext===a))
 const free=preferred.length?preferred:available
 // Prefer the next role, but never queue behind an occupied station. A short staggered
 // start is better than clustering all actors on the same route.
 const cost=(s:typeof free[number])=>a.roleCounts[s.role]*5+((roles.indexOf(s.role)-a.nextRole+4)%4)*.6+s.delay
 free.sort((x,y)=>cost(x)-cost(y))
 const choice=free[0];if(!choice)return
 const {role,i}=choice,delay=Math.max(0,choice.delay)
 a.station=i;a.role=role;a.roleCounts[role]++;a.nextRole=(roles.indexOf(role)+1)%4;a.taskStartedAt=sim.time+delay;sim.roleStartedAt[role]=a.taskStartedAt
 let steps:Step[]
 if(role==='ladder'){
  sim.ladderOwner=a.id
  steps=[move(v=>ladderFor(v).foot,null,'walk',undefined,true),move(v=>ladderFor(v).top,'block','climb',ladderAngle,true),hold('place',1.1,null,ladderAngle),move(v=>ladderFor(v).foot,null,'climb',ladderAngle,true)]
 }else if(role==='bar'){
  steps=[move(v=>ground(Math.max(-8.6,barX(v)-1.75),3.85)),hold('idle',.3),move(v=>ground(barX(v)-.35,4.55),'block'),hold('place',.9,null,Math.PI)]
 }else if(role==='delivery'){
  const pick=i===2?ground(8.65,3.15):ground(7.85,4.15),drop=i===2?ground(6.1,2.9):ground(4.1,2.75)
  steps=[move(pick),hold('idle',.3),move(drop,'seasonal'),hold('place',1,null,Math.PI)]
 }else{
  const [pick,drop]=i===3?[ground(-2.3,3.35),ground(-5.45,1.65)]:i===4?[ground(1.1,3.7),ground(-1.2,1.7)]:[ground(-4.4,4.15),ground(-3.65,2.15)]
  steps=[move(pick),hold('idle',.3),move(drop,'block'),hold('place',.9,null,Math.PI)]
 }
 a.steps=delay>.001?[hold('idle',delay),...steps]:steps
}
const angle=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))
function safe(a:Actor){return a.position[1]<.06&&a.pose!=='climb'&&a.role!=='ladder'}
function enqueue(a:Actor,kind:EventKind,now:number,manual=false){
 // A slider may generate dozens of cheer events per second. Keep at most one
 // pending event, reject repeat events during a cooldown, and prioritize work.
 if(a.pending.length||a.interrupt.length||(!manual&&now<a.nextEventAt))return
 a.pending.push(kind)
}
function choose(sim:Simulation,kind:EventKind,manual=false){
 if(kind==='snow')return
 const candidates=sim.actors.filter(a=>safe(a)&&!a.interrupt.length&&!a.pending.length&&(manual||sim.time>=a.nextEventAt))
 if(kind==='cheer'){for(const a of candidates)enqueue(a,kind,sim.time,manual);return}
 if(!candidates.length)return
 if(kind==='wave'){
  let pair:Actor[]=[];let best=2.5
  for(let i=0;i<candidates.length;i++)for(let j=i+1;j<candidates.length;j++){
   const a=candidates[i],b=candidates[j],d=distance(a.position,b.position)
   if(d<best){best=d;pair=[a,b]}
  }
  if(pair.length===2){
   const [a,b]=pair
   for(const [one,other] of [[a,b],[b,a]]){one.interrupt=[hold('wave',1.65,null,Math.atan2(other.position[0]-one.position[0],other.position[2]-one.position[2]))];one.nextEventAt=sim.time+8}
  }else enqueue(candidates[Math.floor(sim.time)%candidates.length],kind,sim.time,manual)
  return
 }
 const who=kind==='fall'?candidates.find(a=>a.carry==='seasonal')??candidates.find(a=>a.role==='delivery'):kind==='place'?candidates.find(a=>a.role==='bar'||a.role==='builder'):undefined
 enqueue(who??candidates[Math.floor(sim.time/3)%candidates.length],kind,sim.time,manual)
}
function startEvent(a:Actor,k:EventKind){
 // No start-position teleport: do the event at the current position, then resume the same task.
 if(k==='fall'){a.drop=copy(a.position);a.interrupt=[hold('fall',2.8),hold('idle',.4)]}
 else if(k==='rest')a.interrupt=[hold('rest',3)]
 else if(k==='wave')a.interrupt=[hold('wave',2.3)]
 else if(k==='rare')a.interrupt=[hold('dance',2.5)]
 else if(k==='cheer')a.interrupt=[hold('cheer',2.5)]
 else if(k==='place')a.interrupt=[hold('place',.9)]
}
function setPose(a:Actor,p:Pose,carry:Carry){if(a.pose!==p){a.pose=p;a.poseTime=0}a.carry=carry}
// Bounded, collision-aware ground steering. Test the actual next position,
// including stationary colleagues; use a lookahead and stable passing side to
// avoid following the same path or walking straight through another worker.
function groundMove(sim:Simulation,a:Actor,q:V,dt:number,p:number):{moved:number,remaining:number}{
 const dx=q[0]-a.position[0],dz=q[2]-a.position[2],d=Math.hypot(dx,dz)
 if(d<.001)return {moved:0,remaining:0}
 const step=Math.min(d,1.65*dt),heading=Math.atan2(dx,dz)
 const obstacles=sim.actors.filter(b=>b!==a&&b.position[1]<.85).map(b=>b.position)
 if(sim.ladderOwner!==null&&sim.ladderOwner!==a.id)obstacles.push(ladderFor(p).foot)
 const old=a.position,sign=a.steer<0?-1:a.steer>0?1:a.id%2?1:-1
 const offsets=[0,sign*.45,-sign*.45,sign*.92,-sign*.92,sign*1.45,-sign*1.45,sign*2,-sign*2,Math.PI]
 let best:{pos:V,yaw:number,offset:number,score:number}|null=null
 for(const offset of offsets){
  const yaw=heading+offset,ux=Math.sin(yaw),uz=Math.cos(yaw)
  const next:V=[old[0]+ux*step,0,old[2]+uz*step]
  if(next[0]<-9.05||next[0]>9.05||next[2]<1.2||next[2]>4.72)continue
  let score=Math.cos(offset)*2.2-Math.abs(offset)*.12,valid=true
  const look=Math.min(.9,d)
  for(const b of obstacles){
   const prev=distance(old,b),after=distance(next,b)
   if(after<CLEARANCE-1e-6&&after<prev-1e-6){valid=false;break}
   if(prev<CLEARANCE&&after<=prev+1e-6){valid=false;break}
   const along=Math.max(0,Math.min(look,(b[0]-old[0])*ux+(b[2]-old[2])*uz))
   const closest=Math.hypot(b[0]-old[0]-ux*along,b[2]-old[2]-uz*along)
   if(closest<CLEARANCE+.13)score-=(CLEARANCE+.13-closest)*4.5
  }
  if(!valid)continue
  if(Math.sign(offset)===Math.sign(a.steer)&&Math.abs(offset)>.1)score+=.35
  if(!best||score>best.score)best={pos:next,yaw,offset,score}
 }
 if(!best)return {moved:0,remaining:d}
 a.position=best.pos
 a.steer=Math.abs(best.offset)>.1?Math.sign(best.offset):Math.abs(a.steer)>0&&d>.8?a.steer:0
 a.yaw+=angle(a.yaw,best.yaw)*Math.min(1,dt*9)
 return {moved:step,remaining:distance(a.position,q)}
}
function updateStep(sim:Simulation,a:Actor,step:Step,dt:number,p:number):boolean{
 const yaw=typeof step.yaw==='function'?step.yaw(p):step.yaw
 if(step.target){
  const q=typeof step.target==='function'?step.target(p):step.target
  const dx=q[0]-a.position[0],dy=q[1]-a.position[1],dz=q[2]-a.position[2],d=Math.hypot(dx,dy,dz)
  if(d<.000001)return true
  if(step.pose!=='climb'&&a.position[1]<.06&&q[1]===0){
   const before=d,{moved,remaining}=groundMove(sim,a,q,dt,p)
   step.blocked=(remaining<before-.001)?0:(step.blocked??0)+dt
   setPose(a,moved>.00001?step.pose:'idle',step.carry);a.poseTime+=dt
   if(remaining<.025){a.steer=0;return true}
   // Work from an adjacent spot when the exact non-ladder endpoint is occupied.
   if(!step.exact&&(step.blocked??0)>.65&&remaining<1.15){a.steer=0;return true}
   return false
  }
  setPose(a,step.pose,step.carry);a.poseTime+=dt
  const v=step.pose==='climb'?1.1:1.65,rate=Math.min(1,v*dt/d)
  // The ladder has an exclusive owner and reserved ground clearance.
  a.position[0]+=dx*rate;a.position[1]+=dy*rate;a.position[2]+=dz*rate
  const facing=yaw??(Math.hypot(dx,dz)>.04?Math.atan2(dx,dz):a.yaw);a.yaw+=angle(a.yaw,facing)*Math.min(1,dt*9)
  return d<=v*dt
 }
 setPose(a,step.pose,step.carry);a.poseTime+=dt
 if(yaw!==undefined)a.yaw+=angle(a.yaw,yaw)*Math.min(1,dt*9)
 step.seconds=(step.seconds??0)-dt
 return step.seconds<=0
}
export function advanceSimulation(sim:Simulation,progress:number,dt:number,event:MotionEvent|null){
 const total=count(progress)
 if(sim.actors.length>total){for(const a of sim.actors.slice(total))release(sim,a);sim.actors.length=total}
 while(sim.actors.length<total){const a=actorFor(sim,sim.actors.length,progress);sim.actors.push(a);assign(sim,a,progress)}
 if(dt<=0)return
 sim.time+=dt
 if(event&&event.seq!==sim.seen){sim.seen=event.seq;choose(sim,event.kind,event.manual)}
 for(const a of sim.actors){
  a.phase+=dt
  if(!a.interrupt.length&&a.pending.length&&safe(a)){startEvent(a,a.pending.shift()!);a.nextEventAt=sim.time+8}
  if(a.interrupt.length){if(updateStep(sim,a,a.interrupt[0],dt,progress)){a.interrupt.shift();if(!a.interrupt.length)a.drop=null}continue}
  if(!a.steps.length){release(sim,a);assign(sim,a,progress)}
  if(a.steps.length&&updateStep(sim,a,a.steps[0],dt,progress))a.steps.shift()
 }
}
