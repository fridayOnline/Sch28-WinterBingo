import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import test from 'node:test'
import {change,state,Problem} from '../worker/bingo.ts'

// The few D1 calls bingo.ts uses, on Node's SQLite. batch is one transaction, like D1.
function d1(sql){
 const stmt=(text,args=[])=>({
  bind:(...next)=>stmt(text,next),
  first:async()=>sql.prepare(text).get(...args)??null,
  all:async()=>({results:sql.prepare(text).all(...args)}),
  run:()=>/^\s*select/i.test(text)?{results:sql.prepare(text).all(...args)}:(sql.prepare(text).run(...args),{results:[]})
 })
 return {prepare:text=>stmt(text),batch:async list=>{
  sql.exec('BEGIN')
  try{const out=list.map(s=>s.run());sql.exec('COMMIT');return out}catch(e){sql.exec('ROLLBACK');throw e}
 }}
}
// Fictional roster: A has members 1 and 2, B has member 3.
function setup(){
 const sql=new DatabaseSync(':memory:')
 sql.exec(readFileSync(new URL('../migrations/0001_initial.sql',import.meta.url),'utf8'))
 sql.exec(readFileSync(new URL('../migrations/0002_roster_keys.sql',import.meta.url),'utf8'))
 sql.exec(`INSERT INTO groups(id,name) VALUES('A','A班'),('B','B班');
  INSERT INTO members(id,group_id,name,role) VALUES(1,'A','メンターA','mentor'),(2,'A','メンバーA','member'),(3,'B','メンバーB','member');
  INSERT INTO bingo_cards(group_id) VALUES('A'),('B');`)
 return {sql,db:d1(sql)}
}
const dec20=Date.parse('2026-12-20T12:00:00+09:00'),jan8=Date.parse('2027-01-08T12:00:00+09:00')
const card=async(db,at=dec20)=>(await state(db,at)).groups.find(g=>g.id==='A')
const rejects=(promise,status)=>assert.rejects(promise,e=>e instanceof Problem&&e.status===status)

test('save, complete and undo bump the revision once each',async()=>{
 const {db}=setup()
 assert.equal(await change(db,'A',{expectedRevision:0,action:'save',position:7,title:' 本を読む ',creatorId:2},dec20),true)
 assert.equal(await change(db,'A',{expectedRevision:1,action:'complete',position:7,achieverId:2},dec20),true)
 let a=await card(db)
 assert.deepEqual([a.revision,a.missions[7].title,a.missions[7].completedBy,a.completed,a.today],[2,'本を読む','メンバーA',[7],[7]])
 assert.deepEqual((await card(db,dec20+86400000)).today,[],'today resets on the next JST day')
 assert.equal(await change(db,'A',{expectedRevision:2,action:'undo',position:7},dec20),true)
 a=await card(db)
 assert.deepEqual([a.revision,a.completed],[3,[]])
})

test('a stale revision is rejected and writes nothing',async()=>{
 const {db}=setup()
 await change(db,'A',{expectedRevision:0,action:'save',position:0,title:'片付け',creatorId:1},dec20)
 await rejects(change(db,'A',{expectedRevision:0,action:'save',position:1,title:'運動',creatorId:1},dec20),409)
 const a=await card(db)
 assert.deepEqual([a.revision,a.missions[1]],[1,null])
})

test('people from another group are rejected',async()=>{
 const {db}=setup()
 await rejects(change(db,'A',{expectedRevision:0,action:'save',position:0,title:'片付け',creatorId:3},dec20),400)
 await change(db,'A',{expectedRevision:0,action:'save',position:0,title:'片付け',creatorId:1},jan8)
 await rejects(change(db,'A',{expectedRevision:1,action:'complete',position:0,achieverId:3},jan8),400)
})

test('only the creator completes, except on the JST help day',async()=>{
 const {db}=setup()
 await change(db,'A',{expectedRevision:0,action:'save',position:0,title:'片付け',creatorId:1},dec20)
 await rejects(change(db,'A',{expectedRevision:1,action:'complete',position:0,achieverId:2},dec20),403)
 assert.equal(await change(db,'A',{expectedRevision:1,action:'complete',position:0,achieverId:2},jan8),true)
 assert.equal((await card(db,jan8)).missions[0].completedBy,'メンバーA')
})

test('editing a completed mission resets it, an unchanged save does nothing',async()=>{
 const {db}=setup()
 await change(db,'A',{expectedRevision:0,action:'save',position:3,title:'運動',creatorId:2},dec20)
 await change(db,'A',{expectedRevision:1,action:'complete',position:3,achieverId:2},dec20)
 assert.equal(await change(db,'A',{expectedRevision:2,action:'save',position:3,title:'運動',creatorId:2},dec20),false)
 await change(db,'A',{expectedRevision:2,action:'save',position:3,title:'毎日運動',creatorId:2},dec20)
 const a=await card(db)
 assert.deepEqual([a.revision,a.completed,a.missions[3].title],[3,[],'毎日運動'])
})

test('shuffle moves cells but keeps ids, creators and completion times',async()=>{
 const {sql,db}=setup()
 let rev=0
 for(const p of [0,5,12,24]){await change(db,'A',{expectedRevision:rev++,action:'save',position:p,title:'M'+p,creatorId:2},dec20)}
 await change(db,'A',{expectedRevision:rev++,action:'complete',position:12,achieverId:2},dec20)
 const rows=()=>sql.prepare('SELECT id,position,title,creator_id,completed_by,completed_at FROM missions ORDER BY id').all().map(r=>({...r}))
 const before=rows()
 await change(db,'A',{expectedRevision:rev,action:'shuffle'},dec20)
 const after=rows(),strip=list=>list.map(({position,...rest})=>rest)
 assert.deepEqual(strip(after),strip(before))
 assert.equal(new Set(after.map(r=>r.position)).size,4)
 assert.equal((await card(db)).revision,rev+1)
})

test('bad input is rejected before touching the database',async()=>{
 const {db}=setup()
 await rejects(change(db,'A',{expectedRevision:0,action:'save',position:25,title:'x',creatorId:1}),400)
 await rejects(change(db,'A',{expectedRevision:0,action:'save',position:0,title:'   ',creatorId:1}),400)
 await rejects(change(db,'A',{expectedRevision:0,action:'drop'}),400)
 await rejects(change(db,'Z',{expectedRevision:0,action:'shuffle'}),404)
 await rejects(change(db,'A',{expectedRevision:0,action:'undo',position:4}),404)
})

test('the second card is separate and only usable while published',async()=>{
 const {sql,db}=setup()
 sql.exec("INSERT INTO bingo_cards(group_id,card_number) VALUES('A',2)")
 const save={cardNumber:2,expectedRevision:0,action:'save',position:0,title:'運動',creatorId:2}
 await rejects(change(db,'A',save,dec20),404)
 await rejects(change(db,'A',{...save,cardNumber:3},dec20,true),400)
 assert.equal(await change(db,'A',save,dec20,true),true)
 const shown=(await state(db,dec20,true)).groups.find(g=>g.id==='A')
 assert.deepEqual([shown.revision,shown.missions[0],shown.secondCard.revision,shown.secondCard.missions[0].title],[0,null,1,'運動'])
 assert.equal((await card(db)).secondCard,undefined)
})

test('運営2名は全班で作成でき、他人のお助け達成は所属班に限る',async()=>{
 const {sql,db}=setup()
 sql.exec('DELETE FROM bingo_cards; DELETE FROM members; DELETE FROM groups;')
 sql.exec(readFileSync(new URL('../seed/roster.sql',import.meta.url),'utf8'))
 sql.exec('INSERT INTO bingo_cards(group_id,card_number) SELECT id,2 FROM groups')
 for(const g of (await state(db,dec20,true)).groups){
  const authors=[...g.members,...g.guestCreators].filter(m=>['めるつ','おかゆ'].includes(m.name))
  assert.equal(authors.length,2)
  for(const cardNumber of [1,2]){
   for(const [position,author] of authors.entries()){
    const op={cardNumber,position,expectedRevision:position*2}
    await change(db,g.id,{...op,action:'save',title:'確認',creatorId:author.id},dec20,true)
    const done={...op,action:'complete',expectedRevision:op.expectedRevision+1}
    if(g.id!=='L')await rejects(change(db,g.id,{...done,achieverId:authors[1-position].id},jan8,true),400)
    await change(db,g.id,{...done,achieverId:author.id},dec20,true)
   }
  }
 }
})
