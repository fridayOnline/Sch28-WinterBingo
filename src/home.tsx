import React from 'react'

type CardProgress = { completed: number[]; today:number[] }
export type Group = CardProgress & { id: string; name: string; secondCard?: CardProgress }
export type SeasonSelection = {mode:number;archive:"xmas"|"nenmatsu"|null}
declare global { interface Window { WinterBingoLive: {groups:()=>Group[];ready:Promise<unknown>;signal:string;art:(groupId:string,mode:number)=>string}; WinterBingoSeason: {resolve:(search?:string,now?:number)=>SeasonSelection;url:(path:string,args?:Record<string,string>,selection?:SeasonSelection)=>string;watch:(onChange:(selection:SeasonSelection)=>void)=>()=>void} } }
export const readGroups = ():Group[] => window.WinterBingoLive.groups()
const lines = [...Array.from({length:5},(_,r)=>Array.from({length:5},(_,c)=>r*5+c)),...Array.from({length:5},(_,c)=>Array.from({length:5},(_,r)=>r*5+c)),[0,6,12,18,24],[4,8,12,16,20]]
const completedLines = (g:CardProgress)=>lines.filter(l=>l.every(n=>g.completed.includes(n)))
export const bingoCount = (g:CardProgress)=>completedLines(g).length
export const percent = (g:CardProgress)=>g.completed.length*4
export const totalPercent=(groups:Group[])=>Math.round(groups.reduce((n,g)=>n+g.completed.length,0)/(Math.max(1,groups.length)*25)*100)
export const todayPercent=(groups:Group[])=>Math.round(groups.reduce((n,g)=>n+g.today.length,0)/(Math.max(1,groups.length)*25)*100)
export const seasonIcon=(mode:number)=>'/icons/'+(['gift','snowman','kadomatsu'][mode]||'gift')+'.png'
type Metric='progress'|'bingo'
export function metricValue(group:Group, metric:Metric) {
 const value = metric === 'progress' ? percent : bingoCount
 return value(group) + (group.secondCard ? value(group.secondCard) : 0)
}
const groupUrl=(g:Group,selection:SeasonSelection)=>window.WinterBingoSeason.url("/card-preview.html",{group:g.id},selection)

function RankColumn({selection,groups,metric}:{selection:SeasonSelection;groups:Group[];metric:Metric}) {
 const maxLines = groups.some(group => group.secondCard) ? 24 : 12
 const values=[...new Set(groups.map(g=>metricValue(g,metric)))].sort((a,b)=>b-a).slice(0,3)
 return <section className="rank-column" aria-labelledby={metric+'-title'}>
  <h3 id={metric+'-title'}>{metric==='progress'?'達成率':'ビンゴ数'}</h3>
  <div className="rank-list">
  {values.map((value,i)=>{
    const tied=groups.filter(g=>metricValue(g,metric)===value)
    return <div className="rank-row" key={metric+value}>
      <div className={'rank-number rank-'+(i+1)}><span>{i+1}</span><small>位</small></div>
      <div className="rank-main"><div className="rank-names">{tied.map(g=><a key={g.id} href={groupUrl(g,selection)}>{g.name}</a>)}</div><span className="rank-bar" aria-hidden="true"><i style={{width:Math.min(100,metric==='progress'?value:value/maxLines*100)+'%'}}/></span></div>
      <div className={'rank-score'+(metric==='progress'&&value>100?' over-complete':'')}><strong>{value}{metric==='progress'?'%':''}</strong>{metric==='bingo'&&<span>LINE</span>}</div>
    </div>
  })}
  </div>
 </section>
}
function Ranking({selection,groups}:{selection:SeasonSelection;groups:Group[]}) {
 return <section className="home-section ranking" aria-labelledby="ranking-title" id="ranking">
  <div className="section-heading"><h2 id="ranking-title">ランキング</h2></div>
  <div className="ranking-columns"><RankColumn selection={selection} groups={groups} metric="progress"/><RankColumn selection={selection} groups={groups} metric="bingo"/></div>
 </section>
}

// Both views use the same fixed group+season illustration.
function MiniBingo({group,mode}:{group:Group;mode:number}){
 const done=new Set(group.completed),full=done.size===25
 const art=window.WinterBingoLive.art(group.id,mode)
 return <span className={'mini-board'+(full?' all-complete':'')} aria-hidden="true">
  <span className="mini-board-grid">
   <span className="board-art-layer">
    <img className="board-art-image" src={art} alt="" loading="lazy" draggable={false}/>
    <span className="board-art-title">BINGO!</span>
   </span>
   {Array.from({length:25},(_,i)=><span key={i} className={'mini-cell '+(done.has(i)?'done':'todo')}/>)}
  </span>
 </span>
}
function GroupList({mode,groups,selection}:{mode:number;groups:Group[];selection:SeasonSelection}){
 return <section id="groups" className="home-section group-section" aria-labelledby="groups-title">
  <div className="section-heading"><h2 id="groups-title">ビンゴカード一覧</h2></div>
  <div className="group-list">
  {groups.map(g=><a key={g.id} className="group-card" href={groupUrl(g,selection)} aria-label={g.name+'のビンゴカード'+(g.completed.length===25?'、全マス達成':'')}>
   <MiniBingo group={g} mode={mode}/>
   <span className="group-name">{g.name}</span>
  </a>)}
  </div>
 </section>
}
export function HomeSections({mode,groups,selection}:{mode:number;groups:Group[];selection:SeasonSelection}){
 return <div className="home-content"><Ranking selection={selection} groups={groups}/><GroupList mode={mode} groups={groups} selection={selection}/></div>
}
