import assert from 'node:assert/strict'
import {glyphs,ladderFor,createSimulation,advanceSimulation} from '../src/motion.ts'
for(let p=0;p<=100;p++){
 const l=ladderFor(p),s=String(p)
 assert.equal(glyphs[s[0]][0][l.col],'1')
 assert.equal(l.top[0],-7.6+l.col*l.unit)
 assert.equal(l.foot[1],0)
 assert(l.top[2]>l.unit*.75)
}
for(const p of [0,10,18,68,71,79,100]){
 const s=createSimulation(p),visited=s.actors.map(()=>new Set())
 let seq=0,dt=1/60
 for(let i=0;i<60*180;i++){
  const event=i%780===0?{kind:['rest','wave','cheer','rare','fall','place','snow'][seq%7],seq:++seq}:null
  const old=s.actors.map(a=>[...a.position])
  advanceSimulation(s,p,dt,event)
  s.actors.forEach((a,j)=>{assert(Math.hypot(...a.position.map((v,k)=>v-old[j][k]))<=1.65*dt+1e-7,'movement exceeded max speed');if(a.role)visited[j].add(a.role)})
  assert(s.actors.filter(a=>a.role==='ladder').length<=1)
 }
 for(const [id,v] of visited.entries()) assert.equal(v.size,4,'worker '+id+' missing a task at '+p+'%: '+[...v])
}
const changing=createSimulation(68)
for(let i=0;i<60*20;i++){
 const p=i<300?10:i<600?100:i<900?72:25
 const old=changing.actors.map(a=>[...a.position]);advanceSimulation(changing,p,1/60,null)
 changing.actors.forEach((a,j)=>{if(old[j])assert(Math.hypot(...a.position.map((v,k)=>v-old[j][k]))<=1.65/60+1e-7)})
}
console.log('PASS: 101 ladder anchors; role rotation, exclusive ladder use, and movement limits across 7 progress levels and progress changes.')

// Regression: refresh at every possible progress value, flood with progress-cheer
// events, then continue normal activity for 3 minutes. All stations are unique,
// no bodies overlap on the ground, and nobody remains idle or jumps indefinitely.
let shortest=Infinity,longestIdle=0,longestStill=0
for(let p=0;p<=100;p++){
 const sim=createSimulation(p),ids=sim.actors.map(a=>a.id)
 const visits=ids.map(()=>new Set()),idle=ids.map(()=>0),still=ids.map(()=>0),cheer=ids.map(()=>0)
 let seq=0
 const lastStart={}
 const starts=new Map()
 for(let i=0;i<60*210;i++){
  const old=sim.actors.map(a=>[...a.position])
  const e=i<480?{kind:'cheer',seq:++seq}:i%780===0?{kind:['rest','wave','cheer','rare','fall','place','snow'][seq%7],seq:++seq}:null
  advanceSimulation(sim,p,1/60,e)
  assert.equal(new Set(sim.actors.map(a=>a.station)).size,sim.actors.length,'shared work station')
  for(const a of sim.actors){
   assert.notEqual(a.role,null,'unassigned worker')
   assert(a.pending.length<=1,'event queue overflow')
   assert(a.interrupt.length<=2,'interrupt queue overflow')
   visits[a.id].add(a.role)
   const key=a.role+':'+a.taskStartedAt
   if(starts.get(a.id)!==key){
    starts.set(a.id,key)
    if(lastStart[a.role]!==undefined)assert(a.taskStartedAt-lastStart[a.role]>=1-1e-6,'same role started less than 1 second apart')
    lastStart[a.role]=a.taskStartedAt
   }
   idle[a.id]=a.pose==='idle'?idle[a.id]+1:0
   still[a.id]=Math.hypot(...a.position.map((v,k)=>v-old[a.id][k]))<.005?still[a.id]+1:0
   cheer[a.id]=a.pose==='cheer'?cheer[a.id]+1:0
   longestIdle=Math.max(longestIdle,idle[a.id]/60);longestStill=Math.max(longestStill,still[a.id]/60)
   assert(idle[a.id]<60*3,'idle too long at '+p+'%')
   assert(still[a.id]<60*6,'no movement too long at '+p+'%')
   assert(cheer[a.id]<60*2.6,'cheer stuck')
   for(const b of sim.actors)if(b.id>a.id&&Math.abs(a.position[1]-b.position[1])<.85){
    const d=Math.hypot(a.position[0]-b.position[0],a.position[2]-b.position[2])
    shortest=Math.min(shortest,d)
    assert(d>=.86,'workers overlapped at '+p+'%')
   }
  }
 }
 for(const [id,v] of visits.entries())assert.equal(v.size,4,'worker '+id+' missing a role at '+p+'%: '+[...v])
}
console.log('PASS: all 101 fresh starts, unique station reservations, staggered starts, role rotation, cheer flood, and clearance. Shortest distance: '+shortest.toFixed(3)+', longest idle: '+longestIdle.toFixed(2)+'s, longest stationary: '+longestStill.toFixed(2)+'s.')
