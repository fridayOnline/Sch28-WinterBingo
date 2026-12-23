import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import {completionText,seasonText,send} from '../worker/notify.ts'

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const site='https://example.test'
const hook='https://discord.test/api/webhooks/1/secret-token'
// Fictional board: `done` cells are completed, cell 7 holds the mission under test.
const board=(done,title='本を読む')=>({id:'B',name:'B班',completed:Array.from({length:done},(_,i)=>i),
 missions:Array.from({length:25},(_,i)=>i===7?{title,completedBy:'メンバーB'}:null)})

// Replaces fetch and console.error for one run; returns the requests and the log lines.
async function capture(replies,run){
 const calls=[],logs=[],original={fetch:globalThis.fetch,error:console.error}
 globalThis.fetch=async(url,init)=>{calls.push({url,...init,body:JSON.parse(init.body)});const next=replies.shift();if(next instanceof Error)throw next;return next}
 console.error=(...args)=>logs.push(args.join(' '))
 try{await run()}finally{globalThis.fetch=original.fetch;console.error=original.error}
 return {calls,logs}
}

test('1枚目の達成は1枚目だけの達成率を伝える',()=>{
 assert.equal(completionText({...board(4),secondCard:board(9)},1,7,site),
  '🎉 B班のメンバーBさんが「本を読む」を達成！\n班の達成率 12% → 16%\nhttps://example.test/card-preview.html?group=B')
})

test('2枚目の達成は両カードを合算し、2枚目のミッション名を使う',()=>{
 const text=completionText({...board(25,'1枚目'),secondCard:board(1,'2枚目')},2,7,site)
 assert.match(text,/「2枚目」/)
 assert.match(text,/100% → 104%/)
})

test('ミッション名の改行と記号で書式が崩れない',()=>{
 assert.match(completionText(board(1,'**本**\n[a](b) <@1> `x`'),1,7,site),/「\\\*\\\*本\\\*\\\* \\\[a\]\(b\) \\<@1> \\`x\\`」/)
})

test('季節の通知日とCronはサイトの切り替わりと一致する',()=>{
 const window={location:{search:'',origin:site},addEventListener(){},document:{querySelector:()=>({}),addEventListener(){}}}
 vm.runInNewContext(read('public/season.js'),{window,URLSearchParams,setTimeout:()=>0,clearTimeout(){}})
 const mode=window.WinterBingoSeason.calendarMode
 const crons=[]
 for(let at=Date.parse('2026-12-18T00:00:00+09:00');at<Date.parse('2028-01-10T00:00:00+09:00');at+=86400000){
  const changed=mode(at)!==mode(at-1)
  assert.equal(seasonText(at,site)!==null,changed,new Date(at).toISOString())
  if(changed){const utc=new Date(at);crons.push(`${utc.getUTCMinutes()} ${utc.getUTCHours()} ${utc.getUTCDate()} ${utc.getUTCMonth()+1} *`)}
 }
 assert.equal(crons.length,2)
 const config=JSON.parse(read('wrangler.jsonc'))
 assert.deepEqual(config.env.production.triggers.crons,crons)
 assert.equal(config.triggers??config.env.staging.triggers,undefined,'only production is scheduled')
})

test('ウェブフック未登録なら送信しない',async()=>{
 assert.equal((await capture([],()=>send(undefined,'x'))).calls.length,0)
})

test('メンションとURLプレビューを無効にして送る',async()=>{
 const {calls,logs}=await capture([new Response(null,{status:204})],()=>send(hook,'@everyone'))
 assert.equal(calls.length,1)
 assert.equal(calls[0].url,hook)
 assert.deepEqual(calls[0].body,{content:'@everyone',allowed_mentions:{parse:[]},flags:4})
 assert.deepEqual(logs,[])
})

test('送信制限なら1回だけ再送する',async()=>{
 const limited=()=>Response.json({retry_after:0.01},{status:429})
 const ok=await capture([limited(),new Response(null,{status:204})],()=>send(hook,'x'))
 assert.deepEqual([ok.calls.length,ok.logs.length],[2,0])
 const still=await capture([limited(),limited()],()=>send(hook,'x'))
 assert.deepEqual([still.calls.length,still.logs.length],[2,1])
})

test('失敗しても例外を出さず、ログにURLを残さない',async()=>{
 for(const reply of [new Error('failed '+hook),new Response(null,{status:404})]){
  const {calls,logs}=await capture([reply],()=>send(hook,'x'))
  assert.deepEqual([calls.length,logs.length],[1,1])
  assert.ok(!logs[0].includes('secret-token'))
 }
})
