import React,{useEffect,useMemo,useRef,useState,Suspense} from 'react'
import {createRoot} from 'react-dom/client'
import {Canvas,useFrame,useThree} from '@react-three/fiber'
import * as THREE from 'three'
import './style.css'
import './home.css'
import {HomeSections, readGroups, totalPercent, todayPercent, seasonIcon} from './home'
import {glyphs,ladderFor,createSimulation,advanceSimulation,type V,type Simulation,type Carry,type EventKind,type MotionEvent} from './motion'
const THEMES=[
 {name:'Christmas',date:'12.18 – 12.25',bg:'#fff0dc',ink:'#17583a',main:'#17613e',accent:'#c62e2c',gold:'#e6b44f',empty:'#e9d8bf',coat:'#cc2929',hat:'#d9322c'},
 {name:"New Year’s Eve",date:'12.26 – 12.31',bg:'#e6edf2',ink:'#20384e',main:'#29485f',accent:'#7698b1',gold:'#d8b268',empty:'#ced9df',coat:'#7295b0',hat:'#304e68'},
 {name:'New Year',date:'01.01 – 01.08',bg:'#fff4e5',ink:'#304c3e',main:'#b62f30',accent:'#304c3e',gold:'#c9aa60',empty:'#eddfcf',coat:'#b62f30',hat:'#30362f'}
]
type Theme=typeof THEMES[number]
const cube=new THREE.BoxGeometry(1,1,1)
const mats=new Map<string,THREE.MeshStandardMaterial>()
function mat(color:string){if(!mats.has(color))mats.set(color,new THREE.MeshStandardMaterial({color,roughness:.86}));return mats.get(color)!}
function B({at=[0,0,0],size=[1,1,1],color,shadow=true}:{at?:V,size?:V,color:string,shadow?:boolean}){return <mesh position={at} scale={size} geometry={cube} material={mat(color)} castShadow={shadow} receiveShadow/>}
function Blocks({items,color}:{items:{at:V,size:V}[],color:string}){
 const ref=useRef<THREE.InstancedMesh>(null!)
 React.useLayoutEffect(()=>{const o=new THREE.Object3D();items.forEach((b,i)=>{o.position.set(...b.at);o.scale.set(...b.size);o.updateMatrix();ref.current.setMatrixAt(i,o.matrix)});ref.current.instanceMatrix.needsUpdate=true;ref.current.computeBoundingSphere()},[items])
 return <instancedMesh key={items.length} ref={ref} args={[cube,mat(color),items.length]} castShadow receiveShadow/>
}
function Digits({value,theme}:{value:number,theme:Theme}){
 const [voxels,snow]=useMemo(()=>{const a:{at:V,size:V}[]=[],b:{at:V,size:V}[]=[];let s=String(value),u=s.length>2?.44:.62,x=-7.6;for(const ch of s+'%'){const g=glyphs[ch],q=ch==='%'?.34:u;for(let r=0;r<7;r++)for(let j=0;j<g[r].length;j++){if(g[r][j]!=='1')continue;const xx=x+j*q,yy=(6-r)*q+q/2;a.push({at:[xx,yy,0],size:[q*.99,q*.99,q*1.5]});if((r===0||g[r-1][j]==='0')&&(r<3||(r+j)%5===0))b.push({at:[xx,yy+q*.6,0],size:[q*1.00,q*.28,q*1.55]})}x+=6*u}return [a,b]},[value])
 return <><Blocks items={voxels} color={theme.main}/><Blocks items={snow} color="#fffaf5"/></>
}
function Gift({size=1,color='#bc2e2e',gold='#e5b34e'}:{size?:number,color?:string,gold?:string}){
 return <group scale={size}><B at={[0,.48,0]} size={[.92,.96,.86]} color={color}/><B at={[0,.94,0]} size={[1,.15,.94]} color={color}/><B at={[0,.52,.439]} size={[.18,.96,.035]} color={gold}/><B at={[.47,.52,0]} size={[.035,.96,.18]} color={gold}/><B at={[0,1.026,0]} size={[.18,.025,.94]} color={gold}/><B at={[0,1.027,0]} size={[1,.025,.18]} color={gold}/><B at={[-.19,1.13,0]} size={[.32,.17,.25]} color={gold}/><B at={[.19,1.13,0]} size={[.32,.17,.25]} color={gold}/><B at={[0,1.23,0]} size={[.15,.15,.21]} color={gold}/></group>
}
function Pochi({size=1}:{size?:number}){return <group scale={size}><B at={[0,.44,0]} size={[.58,.88,.14]} color="#fffdf7"/><B at={[0,.80,.082]} size={[.58,.16,.025]} color="#bd3031"/><B at={[0,.21,.082]} size={[.58,.13,.025]} color="#bd3031"/><B at={[-.12,.49,.087]} size={[.065,.065,.035]} color="#c52f32"/><B at={[0,.54,.087]} size={[.065,.065,.035]} color="#c52f32"/><B at={[.12,.49,.087]} size={[.065,.065,.035]} color="#c52f32"/><B at={[0,.45,.087]} size={[.07,.06,.035]} color="#c52f32"/></group>}
function SeasonalCarry({mode,theme,size=.4}:{mode:number,theme:Theme,size?:number}){return mode===0?<Gift size={size} color={theme.accent} gold={theme.gold}/>:mode===1?<group scale={size}><B at={[0,.4,0]} size={[.79,.78,.77]} color="#fffdf9"/><B at={[0,.93,0]} size={[.51,.29,.48]} color="#fffdfa"/></group>:<Pochi size={size}/>}
function Prop({theme,mode,i,size=1}:{theme:Theme,mode:number,i:number,size?:number}){
 if(mode===0)return <Gift size={size} color={i%2?theme.main:theme.accent} gold={theme.gold}/>
 if(mode===1&&i===1)return <group scale={size}><B at={[0,.09,0]} size={[1.12,.18,1]} color="#536f66"/><B at={[0,.55,0]} size={[.87,.84,.78]} color="#86988a"/><B at={[0,1.03,0]} size={[.65,.13,.6]} color="#8b9b83"/><B at={[0,1.18,0]} size={[.24,.2,.2]} color="#a5a584"/><B at={[0,.38,.405]} size={[.85,.065,.03]} color="#b7b49b"/></group>
 if(mode===1)return <group scale={size}><B at={[0,.38,0]} size={[.84,.76,.75]} color="#fafafa"/><B at={[0,.99,0]} size={[.59,.56,.57]} color="#fffdfa"/><B at={[0,.72,0]} size={[.64,.12,.62]} color={theme.accent}/><B at={[.16,.53,.32]} size={[.12,.28,.08]} color={theme.accent}/><B at={[-.14,1.06,.298]} size={[.07,.08,.04]} color="#293e4d"/><B at={[.14,1.06,.298]} size={[.07,.08,.04]} color="#293e4d"/><B at={[0,.96,.37]} size={[.1,.09,.18]} color="#e69d4e"/></group>
 if(i===0)return <group scale={size}><B at={[0,.085,0]} size={[1,.17,.9]} color="#b18a54"/><B at={[0,.39,0]} size={[.87,.44,.78]} color="#fffaf1"/><B at={[0,.72,0]} size={[.58,.25,.55]} color="#fffdf5"/><B at={[0,.94,0]} size={[.22,.2,.2]} color="#e7a333"/><B at={[.04,1.06,0]} size={[.15,.05,.09]} color="#41784f"/></group>
 if(i===1)return <group scale={size}><B at={[0,.16,0]} size={[.94,.32,.78]} color="#b09156"/>{[-1,0,1].map((n)=><group key={n}><B at={[n*.25,.72+(n===0?.15:0),0]} size={[.21,.92+(n===0?.3:0),.22]} color="#4d794a"/><B at={[n*.25,.38,0]} size={[.23,.06,.24]} color="#b1b56b"/></group>)}</group>
 return <Pochi size={size}/>
}
const labels:Record<EventKind,string>={place:'ブロック設置',fall:'プレゼントを落とす',rest:'休憩',wave:'あいさつ',snow:'落雪',cheer:'喜ぶ',rare:'ダンス'}
const poses:Record<string,number[]>={idle:[0,0,0,0,0],carry:[-1.1,-1.1,0,0,0],wave:[-2.5,0,0,0,0],climb:[-2,-2,.55,-.55,0],place:[-1.25,-1.25,.15,.15,.13],rest:[0,0,-1.5,-1.5,.08],cheer:[-2.6,-2.6,0,0,0],fall:[-.6,-.6,.3,.3,0],dance:[-2.2,-1.2,.3,-.3,0],walk:[0,0,0,0,0]}
function Worker({id,mode,theme,sim}:{id:number,mode:number,theme:Theme,sim:Simulation}){
 const root=useRef<THREE.Group>(null!),body=useRef<THREE.Group>(null!),la=useRef<THREE.Group>(null!),ra=useRef<THREE.Group>(null!),ll=useRef<THREE.Group>(null!),rl=useRef<THREE.Group>(null!),block=useRef<THREE.Group>(null!),season=useRef<THREE.Group>(null!),dropped=useRef<THREE.Group>(null!)
 const skin='#f0bf9c',white='#fff9ef',dark='#3b302d'
 useFrame((_,delta)=>{
  const a=sim.actors[id];if(!a)return;const dt=Math.min(delta,.05),t=a.phase,pose=a.pose,q=poses[pose],sin=Math.sin(t*10),walk=pose==='walk'||pose==='carry'||pose==='climb',sway=walk?sin*.52:0
  root.current.position.set(...a.position);root.current.rotation.y=a.yaw
  const blend=Math.min(1,dt*12)
  la.current.rotation.x=THREE.MathUtils.lerp(la.current.rotation.x,q[0]+(pose==='wave'?Math.sin(t*13)*.3:pose==='walk'?sway:pose==='climb'?sway*.6:0),blend)
  ra.current.rotation.x=THREE.MathUtils.lerp(ra.current.rotation.x,q[1]+(pose==='walk'||pose==='climb'?-sway:0),blend)
  ll.current.rotation.x=THREE.MathUtils.lerp(ll.current.rotation.x,q[2]-sway,blend)
  rl.current.rotation.x=THREE.MathUtils.lerp(rl.current.rotation.x,q[3]+sway,blend)
  body.current.rotation.z=THREE.MathUtils.lerp(body.current.rotation.z,pose==='fall'?Math.sin(Math.PI*Math.min(1,a.poseTime/2.8))*1.5:pose==='dance'?Math.sin(t*9)*.2:0,blend)
  body.current.position.y=THREE.MathUtils.lerp(body.current.position.y,pose==='rest'?-.23:pose==='cheer'?Math.abs(Math.sin(t*8))*.23:pose==='place'?Math.sin(a.poseTime*18)*Math.exp(-a.poseTime*4)*.08:walk?Math.abs(sin)*.035:0,blend)
  block.current.visible=a.carry==='block';season.current.visible=a.carry==='seasonal';dropped.current.visible=!!a.drop;if(a.drop)dropped.current.position.set(a.drop[0]+.42,0,a.drop[2]+.35)
 })
 const sc=.77
 return <><group ref={root} position={sim.actors[id]?.position??[0,0,0]} scale={sc}><group ref={body}>
  <B at={[0,.56,0]} size={[.49,.5,.35]} color={theme.coat}/>
  <B at={[0,.39,.185]} size={[.49,.085,.04]} color={mode===0?dark:theme.gold}/>
  {mode===0&&<><B at={[0,.39,.22]} size={[.105,.11,.04]} color={theme.gold}/><B at={[0,.31,0]} size={[.49,.05,.36]} color={white}/></>}
  {mode===2&&<><B at={[-.09,.66,.19]} size={[.085,.23,.04]} color={white}/><B at={[.07,.65,.19]} size={[.06,.22,.04]} color={white}/></>}
  <B at={[0,1.03,0]} size={[.49,.41,.43]} color={skin}/>
  <B at={[-.12,1.07,.224]} size={[.065,.075,.025]} color={dark}/><B at={[.12,1.07,.224]} size={[.065,.075,.025]} color={dark}/><B at={[0,1,.255]} size={[.085,.065,.085]} color="#e6a77f"/>
  {mode===0?<><B at={[0,.9,.228]} size={[.47,.12,.09]} color={white}/><B at={[0,1.25,0]} size={[.56,.105,.5]} color={white}/><B at={[0,1.39,0]} size={[.47,.19,.43]} color={theme.hat}/><B at={[-.07,1.53,0]} size={[.32,.11,.34]} color={theme.hat}/><B at={[-.23,1.57,0]} size={[.13,.13,.15]} color={white}/></>:mode===1?<><B at={[0,1.27,0]} size={[.55,.14,.47]} color={theme.hat}/><B at={[0,1.41,0]} size={[.43,.17,.39]} color={theme.hat}/><B at={[0,1.53,0]} size={[.13,.12,.14]} color={white}/><B at={[0,.82,0]} size={[.5,.11,.42]} color={theme.gold}/><B at={[.14,.67,.25]} size={[.12,.25,.06]} color={theme.gold}/></>:<><B at={[0,1.25,0]} size={[.52,.15,.45]} color={theme.hat}/><B at={[0,1.35,-.025]} size={[.43,.09,.4]} color={theme.hat}/><B at={[0,1.08,-.205]} size={[.5,.24,.07]} color={theme.hat}/></>}
  {[[-.32,la],[.32,ra]].map(([x,r],i)=><group key={i} ref={r as React.RefObject<THREE.Group>} position={[x as number,.76,0]}><B at={[0,-.13,0]} size={[.15,.29,.17]} color={theme.coat}/><B at={[0,-.3,0]} size={[.14,.1,.16]} color={skin}/></group>)}
  {[[-.13,ll],[.13,rl]].map(([x,r],i)=><group key={i} ref={r as React.RefObject<THREE.Group>} position={[x as number,.32,0]}><B at={[0,-.12,0]} size={[.19,.24,.2]} color={mode===2?white:dark}/><B at={[0,-.27,.04]} size={[.21,.11,.28]} color={dark}/></group>)}
  <group ref={block} position={[0,.48,.49]} visible={false}><B size={[.35,.35,.35]} color={theme.main}/></group>
  <group ref={season} position={[0,.36,.49]} visible={false}><SeasonalCarry mode={mode} theme={theme}/></group>
 </group></group><group ref={dropped} visible={false}><SeasonalCarry mode={mode} theme={theme}/></group></>
}
function Ladder({progress}:{progress:number}){
 const {top,foot}=ladderFor(progress),start=new THREE.Vector3(...foot),end=new THREE.Vector3(...top),direction=end.clone().sub(start),length=direction.length(),mid=start.clone().add(end).multiplyScalar(.5),rotation=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize()),rungs=Math.max(4,Math.floor(length/.34))
 return <group position={mid} quaternion={rotation}>{[-.22,.22].map(x=><B key={x} at={[x,0,0]} size={[.10,length+.13,.12]} color="#c49154"/>)}{Array.from({length:rungs},(_,i)=><B key={i} at={[0,-length/2+.14+i*(length-.28)/(rungs-1),0]} size={[.5,.09,.1]} color="#dfb371"/>)}</group>
}
function Bar({progress,today,theme}:{progress:number,today:number,theme:Theme}){
 return <group position={[0,.17,5.05]}>{Array.from({length:40},(_,i)=>{let q=(i+.5)*2.5;return <B key={i} at={[-8.15+i*.416,0,0]} size={[.407,.34,.55]} color={q<=progress-today?theme.main:q<=progress?theme.gold:theme.empty}/>})}</group>
}
function CameraFit(){const {camera,size}=useThree();useEffect(()=>{const c=camera as THREE.OrthographicCamera;c.zoom=Math.min(size.width/19.9,size.height/9.6);c.updateProjectionMatrix();c.position.set(2.4,7.4,19);c.lookAt(0,1.65,1.6)},[camera,size]);return null}
function Snow({event,paused,speed}:{event:MotionEvent|null,paused:boolean,speed:number}){
 const ref=useRef<THREE.InstancedMesh>(null!),age=useRef(99),seen=useRef(0),o=useMemo(()=>new THREE.Object3D(),[])
 useFrame((_,d)=>{if(paused)return;if(event&&event.seq!==seen.current){seen.current=event.seq;if(event.kind==='snow')age.current=0}age.current+=d*speed;for(let i=0;i<18;i++){let t=age.current-i*.035;let active=t>0&&t<1.6;o.position.set(-7+i*.18+Math.sin(i)*t*.13,4.35-t*t*1.8,.6+t*.28);o.scale.setScalar(active?.075+(i%3)*.035:0);o.updateMatrix();ref.current.setMatrixAt(i,o.matrix)}ref.current.instanceMatrix.needsUpdate=true})
 return <instancedMesh ref={ref} args={[cube,mat('#fffdf8'),18]} frustumCulled={false}/>
}
const slots:[number,number,number,number][]=[[4.55,0,.55,1.52],[6.3,0,.48,1.18],[7.5,0,.85,.82],[4.6,1.72,.55,.66],[6.3,1.35,.48,.62],[3.73,0,1.6,.66],[5.4,0,2.12,.85],[7.4,.96,.85,.43],[6.35,0,2.1,.56]]
const winterSlots:[number,number,number,number][]=[[4.55,0,.55,1.52],[6.3,0,.48,1.18],[7.7,0,.85,.82],[8.4,0,1.2,.62],[3.65,0,1.8,.58],[5.15,0,2.25,.57],[6.3,0,2.25,.72],[7.2,0,2.35,.48],[8.1,0,2.5,.55]]
function Scene({progress,today,mode,paused,event,speed}:{progress:number,today:number,mode:number,paused:boolean,event:MotionEvent|null,speed:number}){
 const th=THEMES[mode],workers=Math.min(6,2+Math.floor(progress/25)),gifts=Math.min(9,1+Math.floor(progress/12.5))
 const [sim]=useState(()=>createSimulation(progress));useFrame((_,delta)=>advanceSimulation(sim,progress,paused?0:Math.min(delta,.05)*speed,event),-1)
 return <><CameraFit/><ambientLight intensity={1.25}/><hemisphereLight args={['#fffaf0','#c6b8a2',1.2]}/><directionalLight position={[-5,12,8]} intensity={2.15} castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-left={-13} shadow-camera-right={13} shadow-camera-top={13} shadow-camera-bottom={-13} shadow-normalBias={.035}/><mesh rotation={[-Math.PI/2,0,0]} position={[0,-.035,0]} receiveShadow><planeGeometry args={[90,90]}/><shadowMaterial color="#4a3b2b" opacity={.17} depthWrite={false}/></mesh>
 <Digits value={progress} theme={th}/><Ladder progress={progress}/>
 {(mode===0?slots:winterSlots).slice(0,gifts).map(([x,y,z,s],i)=><group key={i} position={[x,y,z]}><Prop size={s} i={i} theme={th} mode={mode}/></group>)}
 <Bar progress={progress} today={today} theme={th}/>
 {Array.from({length:workers},(_,i)=><Worker key={i} id={i} mode={mode} theme={th} sim={sim}/>)}
 <Snow event={event} paused={paused} speed={speed}/></>
}
class SceneBoundary extends React.Component<{fallback:()=>void;children:React.ReactNode},{failed:boolean}>{
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 componentDidCatch(){this.props.fallback()}
 render(){return this.state.failed?null:this.props.children}
}
type SceneProps={progress:number,today:number,mode:number,paused:boolean,event:MotionEvent|null,speed:number}
function FallbackScene(props:SceneProps){
 const canvas=useRef<HTMLCanvasElement>(null!), config=useRef(props);config.current=props
 useEffect(()=>{const cv=canvas.current,ctx=cv.getContext('2d');if(!ctx)return;const c=ctx;let time=0,last=performance.now(),raf=0,seen=0,eventAt=-99;const sim=createSimulation(config.current.progress)
 const shade=(hex:string,f:number)=>{let n=parseInt(hex.slice(1),16);return 'rgb('+[n>>16,(n>>8)&255,n&255].map(v=>Math.min(255,Math.round(v*f))).join(',')+')'}
 const rect=(x:number,y:number,w:number,h:number,col:string)=>{c.fillStyle=col;c.fillRect(x,y,w,h)}
 const poly=(ps:number[][],col:string)=>{c.fillStyle=col;c.beginPath();ps.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.closePath();c.fill()}
 const box=(x:number,y:number,w:number,h:number,d:number,col:string)=>{poly([[x,y],[x+d,y-d*.55],[x+w+d,y-d*.55],[x+w,y]],shade(col,1.15));poly([[x+w,y],[x+w+d,y-d*.55],[x+w+d,y+h-d*.55],[x+w,y+h]],shade(col,.73));rect(x,y,w,h,col);c.strokeStyle='#29261616';c.lineWidth=.6;c.strokeRect(x+.4,y+.4,w-.8,h-.8)}
 const shadow=(x:number,y:number,rx:number,ry:number)=>{c.fillStyle='#5c463414';c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill()}
 const gift=(x:number,y:number,s:number,col:string,gold:string)=>{shadow(x+s/2,y+2,s*.65,5);box(x,y-s,s,s,8,col);rect(x+s*.42,y-s,s*.17,s,gold);box(x-2,y-s-3,s+4,7,8,col);rect(x+s*.42,y-s-3,s*.17,7,gold);box(x+s*.24,y-s-11,s*.22,9,4,gold);box(x+s*.58,y-s-11,s*.22,9,4,gold)}
 const pochi=(x:number,y:number,s:number)=>{box(x,y-s,s*.66,s,4,"#fffdf7");rect(x,y-s,s*.66,s*.17,"#bd3031");rect(x,y-s*.22,s*.66,s*.13,"#bd3031");for(const [dx,dy] of [[.23,.49],[.33,.44],[.43,.49],[.33,.56]])rect(x+s*dx,y-s*dy,s*.09,s*.07,"#c52f32")}
 function person(x:number,y:number,sc:number,dir:number,kind:string,phase:number,p:SceneProps,age:number,holding:Carry){
 const th=THEMES[p.mode],skin='#efba97',dark='#352c28',white='#fff9ef';shadow(x,y+3,15*sc,4);c.save();c.translate(x,y);c.scale(sc*dir,sc)
 if(kind==='fall')c.rotate(Math.sin(Math.PI*Math.min(1,age/4))*1.4)
 if(kind==='rest')c.translate(0,10)
 let walking=kind==='walk'||kind==='carry'||kind==='climb',stride=walking?Math.sin(phase*10)*5:0,bob=kind==='cheer'?Math.abs(Math.sin(phase*8))*10:walking?Math.abs(stride)*.35:0
 c.translate(0,-bob)
 box(-10+stride,-14,9,13,3,dark);box(1-stride,-14,9,13,3,dark);box(-12+stride,-4,12,5,3,dark);box(-1-stride,-4,12,5,3,dark)
 box(-12,-38,24,25,5,th.coat);rect(-12,-19,24,4,p.mode===0?dark:th.gold)
 c.save();c.translate(11,-35);c.rotate(kind==='wave'?-2.4+Math.sin(phase*15)*.25:kind==='cheer'||kind==='rare'?-2.4:holding?-1.2:stride*.10);box(-3,0,8,17,3,th.coat);box(-3,13,8,5,3,skin);c.restore()
 box(-12,-59,24,22,5,skin);if(kind!=='climb'){rect(6,-51,3,4,dark);box(11,-48,5,5,2,skin)}
 if(p.mode===0){if(kind!=='climb')box(0,-44,12,7,3,white);box(-15,-64,30,6,4,white);box(-12,-74,23,10,5,th.hat);box(-9,-80,14,7,3,th.hat);box(-13,-82,7,6,2,white)}
 else if(p.mode===1){box(-14,-64,28,10,5,th.hat);box(-9,-73,18,10,4,th.hat);box(-3,-78,8,6,3,white);rect(-12,-39,24,6,th.gold)}
 else{box(-13,-64,27,8,4,dark);box(-10,-70,21,6,3,dark);rect(-7,-37,5,14,white)}
 if(holding==='block'){box(13,-31,17,17,5,th.main)}else if(holding==='seasonal'){if(p.mode===0)gift(10,-16,19,th.accent,th.gold);else if(p.mode===1){box(11,-30,18,15,4,'#fffdfa');box(15,-38,11,8,3,'#fffdfb')}else pochi(12,-12,24)}
 c.restore()
 }
 function frame(now:number){const p=config.current,th=THEMES[p.mode];let dt=Math.min(.05,(now-last)/1000);last=now;if(!p.paused)time+=dt*p.speed;advanceSimulation(sim,p.progress,p.paused?0:dt*p.speed,p.event);if(p.event&&p.event.seq!==seen){seen=p.event.seq;eventAt=time}let age=time-eventAt,kind=age<4.6?p.event?.kind:null
 const w=cv.clientWidth,h=cv.clientHeight,dpr=Math.min(1.5,window.devicePixelRatio||1);if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr)}c.setTransform(cv.width/1000,0,0,cv.height/500,0,0);c.clearRect(0,0,1000,500)
 shadow(290,336,235,12);let num=String(p.progress),u=num.length>2?25:34,x=105,base=335;for(const ch of num+'%'){let q=ch==='%'?17:u,g=glyphs[ch];for(let r=0;r<7;r++)for(let j=g[r].length-1;j>=0;j--)if(g[r][j]==='1')box(x+j*q,base-(7-r)*q,q-.5,q-.5,12,th.main);for(let r=0;r<7;r++)for(let j=0;j<g[r].length;j++)if(g[r][j]==='1'&&(r===0||g[r-1][j]==='0')&&(r<2||((r+j)%5===0)))box(x+j*q,base-(7-r)*q-7,q,8,12,'#fffaf5');x+=u*6}
 const proj=(v:V):[number,number]=>{const scale=u/(num.length>2?.44:.62),x=105+scale*(v[0]+7.6)+u*.5;return [x>690?690+(x-690)*.78:x,335-v[1]*scale+v[2]*20]}
 const l=ladderFor(p.progress),[fx,fy]=proj(l.foot),[tx,ty0]=proj(l.top),ty=ty0-l.unit*3
 c.strokeStyle='#b98445';c.lineWidth=8;c.beginPath();c.moveTo(fx-12,fy);c.lineTo(tx-12,ty);c.moveTo(fx+12,fy);c.lineTo(tx+12,ty);c.stroke();c.strokeStyle='#d6a75f';c.lineWidth=5;const rungCount=Math.max(4,Math.round((fy-ty)/24));for(let i=0;i<=rungCount;i++){let f=i/rungCount;c.beginPath();c.moveTo(fx-12+(tx-fx)*f,fy+(ty-fy)*f);c.lineTo(fx+12+(tx-fx)*f,fy+(ty-fy)*f);c.stroke()}
 const n=1+Math.floor(p.progress/12.5),positions=p.mode===0?[[707,338,74],[793,338,56],[865,338,43],[710,255,39],[798,272,31],[666,338,34],[760,338,29],[871,283,25],[818,338,23]]:[[715,338,70],[805,338,55],[875,338,48],[930,338,38],[685,354,29],[754,355,34],[820,355,28],[865,355,27],[913,355,28]]
 for(let i=0;i<n;i++){let [a,b,s]=positions[i];if(p.mode===0)gift(a,b,s,i%2?th.main:th.accent,th.gold);else if(p.mode===1){if(i===1){box(a,b-s,s,s,9,'#82988b');box(a-5,b-12,s+10,12,9,'#536f66')}else{box(a,b-s*.72,s,s*.72,8,'#fafcfb');box(a+s*.2,b-s*1.23,s*.6,s*.55,6,'#fffdfb');rect(a+s*.3,b-s*1.02,4,5,'#293e4d');rect(a+s*.62,b-s*1.02,4,5,'#293e4d');rect(a+s*.2,b-s*.68,s*.6,7,th.accent)}}else if(i===0){box(a,b-12,s,12,7,'#ad8250');box(a+s*.1,b-s*.52,s*.8,s*.52-12,8,'#fffdfa');box(a+s*.25,b-s*.85,s*.5,s*.33,6,'#fff9ed');box(a+s*.42,b-s,12,12,4,'#e7a333')}else if(i===1){box(a,b-s*.4,s,s*.4,7,'#b18b55');for(let j=0;j<3;j++)box(a+5+j*s*.28,b-s*(1+j%2*.3),s*.24,s*(.65+j%2*.3),4,'#4d794a')}else{pochi(a,b,s)}}
 shadow(500,465,460,8);for(let i=0;i<40;i++){let v=(i+.5)*2.5;box(40+i*23,438,22,23,7,v<=p.progress-p.today?th.main:v<=p.progress?th.gold:th.empty)}
 for(const a of [...sim.actors].sort((a,b)=>a.position[2]-b.position[2])){let [px,py]=proj(a.position);if(a.position[2]>4)py=335+a.position[2]*20-a.position[1]*u/(num.length>2?.44:.62);person(px,py,.73,Math.sin(a.yaw)<-.07?-1:1,a.pose==='dance'?'rare':a.pose,a.phase,p,a.poseTime,a.carry);if(a.drop){let [dx,dy]=proj(a.drop);if(p.mode===0)gift(dx+20,dy,18,th.accent,th.gold);else if(p.mode===1)box(dx+20,dy-17,17,17,4,'#fffdfa');else pochi(dx+20,dy,23)}}
 if(kind==='snow')for(let j=0;j<15;j++){let t=age-j*.04;if(t>0&&t<1.5)box(128+j*6+Math.sin(j)*t*8,90+t*t*100,5,5,2,'#fffdfa')}
 raf=requestAnimationFrame(frame)
 }raf=requestAnimationFrame(frame);return()=>cancelAnimationFrame(raf)
 },[])
 return <canvas ref={canvas} className="fallback-canvas" aria-label="ボクセルキャラクターの2D互換プレビュー"/>
}
function App(){
 const [groups,setGroups]=useState(readGroups)
 const [selection,setSelection]=useState(()=>window.WinterBingoSeason.resolve(location.search))
 const mode=selection.mode
 const [progress,setProgress]=useState(()=>totalPercent(groups)),[today,setToday]=useState(()=>todayPercent(groups)),[paused,setPaused]=useState(false),[speed,setSpeed]=useState(1),[event,setEvent]=useState<MotionEvent|null>(null),[status,setStatus]=useState('作業中'),[webgl,setWebgl]=useState(()=>{try{return !!document.createElement('canvas').getContext('webgl2')}catch{return false}})
 useEffect(()=>window.WinterBingoSeason.watch(next=>setSelection(next)),[])
 const seq=useRef(0),lastProgressCheer=useRef(-Infinity),th=THEMES[mode]
 useEffect(()=>{const id=location.hash.slice(1);if(id==='groups'||id==='ranking'){const raf=requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView());return()=>cancelAnimationFrame(raf)}},[])

 useEffect(()=>{
   const sync=()=>{const next=readGroups();setGroups(next);setProgress(totalPercent(next));setToday(todayPercent(next))}
   window.addEventListener(window.WinterBingoLive.signal,sync)
   sync()
   return()=>window.removeEventListener(window.WinterBingoLive.signal,sync)
 },[])
 const previousProgress=useRef(progress)
 useEffect(()=>{if(progress>previousProgress.current&&performance.now()-lastProgressCheer.current>3600){lastProgressCheer.current=performance.now();trigger('cheer')}previousProgress.current=progress},[progress])
 function trigger(kind:EventKind,manual=false){setEvent({kind,seq:++seq.current,manual});setStatus(kind==='fall'&&mode!==0?(mode===1?'雪玉を落とす':'ポチ袋を落とす'):labels[kind]);}
 useEffect(()=>{if(paused)return;const timer=setInterval(()=>{const events:EventKind[]=['place','snow','wave','rest','fall','rare'];trigger(events[Math.floor(Math.random()*events.length)])},13000/speed);return()=>clearInterval(timer)},[paused,speed,mode])

 return <main style={{'--bg':th.bg,'--ink':th.ink,'--primary':th.main,'--accent':th.accent,'--gold':th.gold,'--empty':th.empty,'--paper':mode===0?'#FFFAF2':mode===1?'#F5F8FA':'#FFFAF1','--line':mode===0?'#CBBDA8':mode===1?'#A8B9C3':'#D5C5B4','--bingo-surface':mode===0?'#F4E6C2':mode===1?'#e4e3dc':'#f6e8d0','--block-edge':mode===0?'#104c30':mode===1?'#193448':'#812226','--block-light':mode===0?'#408357':mode===1?'#55778e':'#d15b56','--reveal-bg':mode===0?'#E4BD85':mode===1?'#B4CDD9':'#E7C79A'} as React.CSSProperties}>
 <header className="site-header"><a className="site-title" href={window.WinterBingoSeason.url("/",{},selection)}><img src={seasonIcon(mode)} alt="" width="32" height="32"/><span className="brand-text">WINTER BINGO!</span></a><nav aria-label="メインナビゲーション"><a href="#ranking">ランキング</a><a className="nav-primary" href="#groups">ビンゴカードはこちら！</a></nav></header><section className="hero"><div className="hero-heading"><div><h1>冬休みビンゴ！</h1><p>一人ひとりの頑張りを、みんなで応援する冬休み！</p></div><div className="date">12.18 – 01.08<span>{th.name}</span></div></div><div className="progress-label">TOTAL PROGRESS<span className="sr-only">{progress}%</span></div>
 <div className="scene">{webgl?<SceneBoundary fallback={()=>setWebgl(false)}><Canvas orthographic camera={{position:[2.4,7.4,19],zoom:50,near:.1,far:100}} dpr={[1,1.5]} shadows frameloop={paused?'demand':'always'} gl={{antialias:true,alpha:true,powerPreference:'high-performance'}} onCreated={({gl})=>{gl.setClearColor(0x000000,0)}}><Suspense fallback={null}><Scene progress={progress} today={today} mode={mode} paused={paused} event={event} speed={speed}/></Suspense></Canvas></SceneBoundary>:<FallbackScene progress={progress} today={today} mode={mode} paused={paused} event={event} speed={speed}/>}</div>
 <div className="scene-footer"><span><i className="dot done"/>昨日まで {progress-today}% <i className="dot today"/>今日 +{today}%</span></div></section>
 <HomeSections mode={mode} groups={groups} selection={selection}/><footer className="site-footer">WINTER BINGO!</footer></main>
}
const appRoot=document.getElementById('root')!
const reactRoot=createRoot(appRoot)
reactRoot.render(<main style={{padding:24}}>読み込み中…</main>)
window.WinterBingoLive.ready.then(()=>reactRoot.render(<App/>)).catch(()=>reactRoot.render(<main style={{padding:24}}><h1>読み込みに失敗しました</h1><p>接続を確認して、もう一度お試しください。</p><button onClick={()=>location.reload()}>再読み込み</button></main>))
