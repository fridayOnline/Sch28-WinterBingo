import adminPage from './admin.html';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { DurableObject } from 'cloudflare:workers';
import qrcode from 'qrcode-generator';

type Env = {
  DB: D1Database;
  LIVE: DurableObjectNamespace<BingoCoordinator>;
  ASSETS: Fetcher;
  ADMIN_PASSWORD?: string;
  REWARD_URL?: string;
  LOCAL_QR_PREVIEW?: string;
  TEST_CONTROLS?: string;
};
type GroupRow = {id:string;name:string;card_id:number;card_number:number;revision:number};
type MemberRow = {id:number;group_id:string;name:string;role:'mentor'|'member'};
type MissionRow = {id:number;bingo_card_id:number;group_id:string;position:number;title:string;creator_id:number;completed_by:number|null;completed_at:string|null;created_at:string;updated_at:string};
type Operation = {cardNumber?:number;expectedRevision:number;action:'save'|'complete'|'undo'|'delete'|'shuffle';position?:number;title?:string;creatorId?:number;achieverId?:number};
const jstDay = (now=Date.now()) => new Date(now+9*3600000).toISOString().slice(0,10);
const helpAllowed = (now=Date.now()) => jstDay(now)==='2027-01-08';
const json = (value:unknown,status=200) => Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}});
const err = (message:string,status=400)=>json({error:message},status);
function rewardUrl(env: Env) {
  if (env.LOCAL_QR_PREVIEW === 'true' && env.REWARD_URL === 'http://127.0.0.1:8788/') {
    return env.REWARD_URL;
  }
  try {
    const url = new URL(env.REWARD_URL || '');
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
function isPosition(value:unknown):value is number { return typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<25; }
function validId(value:unknown):value is number { return typeof value==='number'&&Number.isInteger(value)&&value>0; }
function shuffleOrder(){
  const order=Array.from({length:25},(_,i)=>i);
  for(let i=24;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
  if(order.every((n,i)=>n===i)){[order[0],order[1]]=[order[1],order[0]]}
  return order;
}
class Problem extends Error { constructor(public status:number,message:string){super(message)} }
function assert(ok:unknown,status:number,message:string): asserts ok {if(!ok)throw new Problem(status,message)};
async function state(db:D1Database,qrPublished:boolean,secondCardPublished:boolean){
  const data=await db.batch([
    db.prepare('SELECT g.id,g.name,c.id AS card_id,c.card_number,c.revision FROM groups g JOIN bingo_cards c ON c.group_id=g.id WHERE c.card_number=1 OR (c.card_number=2 AND ?) ORDER BY g.id,c.card_number').bind(secondCardPublished ? 1 : 0),
    db.prepare('SELECT id,group_id,name,role FROM members ORDER BY CASE role WHEN \'mentor\' THEN 0 ELSE 1 END,id'),
    db.prepare('SELECT m.* FROM missions m JOIN bingo_cards c ON c.id=m.bingo_card_id AND c.card_number IN (1,2) ORDER BY m.position')
  ]);
  const groups=data[0].results as unknown as GroupRow[],members=data[1].results as unknown as MemberRow[],missions=data[2].results as unknown as MissionRow[];
  const now=Date.now(),day=jstDay(now);
  const boards = groups.map(g=>{
    const people=members.filter(m=>m.group_id===g.id),rows=missions.filter(m=>m.bingo_card_id===g.card_id);
    const byId=new Map(people.map(m=>[m.id,m.name]));
    const cells=Array.from({length:25},()=>null as null|{id:number;title:string;author:string;creatorId:number;completedBy:string|null;completedAt:string|null});
    for(const row of rows)cells[row.position]={id:row.id,title:row.title,author:byId.get(row.creator_id)||'',creatorId:row.creator_id,completedBy:row.completed_by===null?null:byId.get(row.completed_by)||null,completedAt:row.completed_at};
    return {id:g.id,name:g.name,cardNumber:g.card_number,revision:g.revision,members:people.map(({id,name,role})=>({id,name,role})),missions:cells,completed:rows.filter(m=>m.completed_at!==null).map(m=>m.position),today:rows.filter(m=>m.completed_at&&jstDay(Date.parse(m.completed_at))===day).map(m=>m.position)};
  });
  return {
    serverNow:new Date(now).toISOString(), jstDay:day, helpAllowed:helpAllowed(now),
    qrPublished, secondCardPublished,
    groups:boards.filter(board=>board.cardNumber===1).map(board=>({
      ...board,
      secondCard:secondCardPublished ? boards.find(other=>other.id===board.id && other.cardNumber===2) : undefined
    }))
  };
}

async function change(db:D1Database,groupId:string,raw:unknown,secondCardPublished:boolean){
  assert(raw&&typeof raw==='object'&&!Array.isArray(raw),400,'不正なリクエストです。');
  const op=raw as Operation;
  const cardNumber = op.cardNumber === undefined ? 1 : op.cardNumber;
  assert(cardNumber === 1 || cardNumber === 2,400,'カード番号が不正です。');
  assert(cardNumber !== 2 || secondCardPublished,404,'2枚目は非公開です。');
  assert(Number.isInteger(op.expectedRevision)&&op.expectedRevision>=0,400,'更新番号が必要です。');
  assert(['save','complete','undo','delete','shuffle'].includes(op.action),400,'不明な操作です。');
  const card=await db.prepare('SELECT id,revision FROM bingo_cards WHERE group_id=? AND card_number=?').bind(groupId,cardNumber).first<{id:number;revision:number}>();
  assert(card,404,'班が見つかりません。');
  assert(card.revision===op.expectedRevision,409,'別の端末で更新されました。最新のカードでやり直してください。');
  const now=new Date().toISOString();
  const tasks:D1PreparedStatement[]=[];
  if(op.action==='shuffle'){
    const rows=(await db.prepare('SELECT * FROM missions WHERE bingo_card_id=? ORDER BY position').bind(card.id).all<MissionRow>()).results;
    const order=shuffleOrder(),position=new Map(order.map((old,i)=>[old,i]));
    // Atomic delete + reinsert preserves ids and all metadata while avoiding immediate UNIQUE collisions.
    tasks.push(db.prepare('DELETE FROM missions WHERE bingo_card_id=?').bind(card.id));
    for(const m of rows)tasks.push(db.prepare('INSERT INTO missions(id,bingo_card_id,group_id,position,title,creator_id,completed_by,completed_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(m.id,m.bingo_card_id,m.group_id,position.get(m.position)!,m.title,m.creator_id,m.completed_by,m.completed_at,m.created_at,m.updated_at));
  }else{
    assert(isPosition(op.position),400,'マスの位置が不正です。');
    const current=await db.prepare('SELECT * FROM missions WHERE bingo_card_id=? AND position=?').bind(card.id,op.position).first<MissionRow>();
    if(op.action==='save'){
      const title=typeof op.title==='string'?op.title.trim():'';
      assert(title.length>0&&title.length<=120&&validId(op.creatorId),400,'ミッション名と作成者を入力してください。');
      const member=await db.prepare('SELECT id FROM members WHERE group_id=? AND id=?').bind(groupId,op.creatorId).first();
      assert(member,400,'作成者は同じ班のメンバーを指定してください。');
      if(current){
        if(current.title===title&&current.creator_id===op.creatorId)return false;
        tasks.push(db.prepare('UPDATE missions SET title=?, creator_id=?, completed_by=NULL, completed_at=NULL, updated_at=? WHERE id=?').bind(title,op.creatorId,now,current.id));
      }else tasks.push(db.prepare('INSERT INTO missions(bingo_card_id,group_id,position,title,creator_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').bind(card.id,groupId,op.position,title,op.creatorId,now,now));
    }else{
      assert(current,404,'未登録のミッションです。');
      if(op.action==='delete')tasks.push(db.prepare('DELETE FROM missions WHERE id=?').bind(current.id));
      if(op.action==='undo'){
        if(current.completed_at===null)return false;
        tasks.push(db.prepare('UPDATE missions SET completed_by=NULL,completed_at=NULL,updated_at=? WHERE id=?').bind(now,current.id));
      }
      if(op.action==='complete'){
        if(current.completed_at!==null)return false;
        assert(validId(op.achieverId),400,'達成者を指定してください。');
        assert(op.achieverId===current.creator_id||helpAllowed(),403,'お助け達成は1月8日のみ可能です。');
        const member=await db.prepare('SELECT id FROM members WHERE id=? AND group_id=?').bind(op.achieverId,groupId).first();
        assert(member,400,'達成者は同じ班のメンバーを指定してください。');
        tasks.push(db.prepare('UPDATE missions SET completed_by=?,completed_at=?,updated_at=? WHERE id=?').bind(op.achieverId,now,now,current.id));
      }
    }
  }
  tasks.push(db.prepare('UPDATE bingo_cards SET revision=revision+1 WHERE id=?').bind(card.id));
  // All app writes are serialized by the same coordinator. D1 batch is atomic.
  await db.batch(tasks);
  return true;
}

export class BingoCoordinator extends DurableObject<Env> {
  private tail:Promise<unknown>=Promise.resolve();
  private serialize<T>(run:()=>Promise<T>):Promise<T>{
    const next=this.tail.then(run,run);
    this.tail=next.catch(()=>{});
    return next;
  }
  private async cmcaEnabled() {
    return (await this.ctx.storage.get<boolean>('cmcaEnabled')) === true;
  }
  private async secondCardPublished() {
    return (await this.ctx.storage.get<boolean>('secondCardPublished')) === true;
  }
  private async snapshot() {
    const cmcaEnabled = await this.cmcaEnabled();
    const result = await state(this.env.DB, await this.published(), await this.secondCardPublished());
    if (!cmcaEnabled) result.groups = result.groups.filter(group => group.id !== 'L');
    return {...result, cmcaEnabled, testControls: this.env.TEST_CONTROLS === 'true',
      testSeason: this.env.TEST_CONTROLS === 'true' ? (await this.ctx.storage.get<number>('testSeason') ?? null) : null};
  }
  private async testAction(request: Request) {
    if (this.env.TEST_CONTROLS !== 'true') return err('対象が見つかりません。', 404);
    const body = await request.json() as {action?: string; season?: unknown};
    if (body.action === 'season') {
      if (![null, 0, 1, 2].includes(body.season as number | null)) return err('季節が不正です。');
      await this.ctx.storage.put('testSeason', body.season);
    } else if (body.action === 'reset' || body.action === 'midgame') {
      const db = this.env.DB;
      const cmcaEnabled = await this.cmcaEnabled();
      const cardLimit = await this.secondCardPublished() ? 2 : 1;
      const scope = " WHERE card_number <= " + cardLimit + (cmcaEnabled ? '' : " AND group_id <> 'L'");
      const tasks = [db.prepare('DELETE FROM missions WHERE bingo_card_id IN (SELECT id FROM bingo_cards' + scope + ')')];
      if (body.action === 'midgame') {
        const {results: cards} = await db.prepare('SELECT id,group_id FROM bingo_cards WHERE card_number=1 ORDER BY group_id').all<{id:number;group_id:string}>();
        const {results: people} = await db.prepare('SELECT id,group_id FROM members ORDER BY id').all<{id:number;group_id:string}>();
        const now = new Date().toISOString();
        const yesterday = new Date(Date.now() - 86400000).toISOString();
        for (const [groupIndex, card] of cards.entries()) {
          // Half the groups have sample missions, with varied progress and completed lines.
          if ((!cmcaEnabled && card.group_id === 'L') || groupIndex % 2) continue;
          const members = people.filter(person => person.group_id === card.group_id);
          if (!members.length) continue;
          const completed = [5, 9, 13, 7, 16, 10][Math.floor(groupIndex / 2) % 6];
          for (let position = 0; position < 20; position++) {
            const member = members[position % members.length].id;
            const done = position < completed;
            const date = position % 3 ? yesterday : now;
            tasks.push(db.prepare('INSERT INTO missions(bingo_card_id,group_id,position,title,creator_id,completed_by,completed_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)')
              .bind(card.id, card.group_id, position, '【テスト】' + ['本を読む','部屋を片付ける','運動する','家族を手伝う','学習を振り返る'][position % 5], member, done ? member : null, done ? date : null, yesterday, now));
          }
        }
      }
      tasks.push(db.prepare('UPDATE bingo_cards SET revision=revision+1' + scope));
      await db.batch(tasks);
    } else {
      return err('操作が不正です。');
    }
    this.notify();
    return json(await this.snapshot());
  }
  private async published(){return !!rewardUrl(this.env)&&await this.ctx.storage.get<boolean>('qrPublished')===true;}
  private notify(){
    for(const connection of this.ctx.getWebSockets()){
      try{connection.send('invalidate')}catch{try{connection.close(1011,'reconnect')}catch{}}
    }
  }
  async fetch(request:Request):Promise<Response>{
    const path=new URL(request.url).pathname;
    if(path==='/ws'&&request.headers.get('Upgrade')?.toLowerCase()==='websocket'){
      const pair=new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      return new Response(null,{status:101,webSocket:pair[0]});
    }
    return this.serialize(async()=>{
      try{
        if(path==='/state'&&request.method==='GET')return json(await this.snapshot());
        if(path==='/reward'&&request.method==='GET'){
          if(!await this.published())return err('まだ公開されていません。',404);
          const url=rewardUrl(this.env)!;
          const qr=qrcode(0,'M');qr.addData(url);qr.make();
          return json({url,image:qr.createDataURL(6,24)});
        }
        if (path === '/admin/second-card' && request.method === 'PUT') {
          const body = await request.json() as {published?:unknown};
          if (typeof body?.published !== 'boolean') return err('公開状態が不正です。');
          if (body.published) {
            await this.env.DB.prepare('INSERT OR IGNORE INTO bingo_cards(group_id,card_number) SELECT id,2 FROM groups').run();
          }
          await this.ctx.storage.put('secondCardPublished',body.published);
          this.notify();
          return json({secondCardPublished:body.published});
        }
        if (path === '/admin/cmca' && request.method === 'PUT') {
          const body = await request.json() as {enabled?:unknown};
          if (typeof body?.enabled !== 'boolean') return err('参加状態が不正です。');
          if (body.enabled && !await this.env.DB.prepare("SELECT id FROM bingo_cards WHERE group_id='L' AND card_number=1").first())
            return err('CMCA班の名簿を同期してください。', 409);
          await this.ctx.storage.put('cmcaEnabled', body.enabled);
          this.notify();
          return json({cmcaEnabled:body.enabled});
        }
        if(path==='/admin/qr'&&request.method==='PUT'){
          const body=await request.json() as {published?:unknown};
          if(typeof body.published!=='boolean')return err('公開状態が不正です。');
          if(body.published&&!rewardUrl(this.env))return err('正式なバーチャル背景URLが設定されていません。',409);
          await this.ctx.storage.put('qrPublished',body.published);this.notify();
          return json({qrPublished:await this.published()});
        }
        if(path==='/admin/test'&&request.method==='POST')return await this.testAction(request);
        const match=path.match(/^\/group\/([A-Za-z0-9_-]{1,40})$/);
        if(match&&request.method==='PATCH'){
          if (match[1] === 'L' && !await this.cmcaEnabled()) return err('班が見つかりません。', 404);
          if(await change(this.env.DB,match[1],await request.json(),await this.secondCardPublished()))this.notify();
          return json(await this.snapshot());
        }
        return err('対象が見つかりません。',404);
      }catch(e){
        if(e instanceof Problem)return err(e.message,e.status);
        if(e instanceof SyntaxError)return err('JSONが不正です。');
        console.error('Bingo coordinator request failed');return err('更新できませんでした。時間をおいて再試行してください。',500);
      }
    });
  }
  webSocketMessage(socket:WebSocket){socket.close(1008,'read only');}
  webSocketClose(socket:WebSocket,code:number){try{socket.close(code,'closed')}catch{}}
  webSocketError(socket:WebSocket){try{socket.close(1011,'reconnect')}catch{}}
}
const app=new Hono<{Bindings:Env}>();
app.use('/api/*',async(c,next)=>{
  if(['PATCH','POST','PUT','DELETE'].includes(c.req.method)){
    const origin=c.req.header('Origin');
    if(origin&&origin!==new URL(c.req.url).origin)return err('許可されていない送信元です。',403);
    if(!c.req.header('Content-Type')?.startsWith('application/json'))return err('JSONで送信してください。',415);
  }
  await next();
});
app.use('/api/*',bodyLimit({maxSize:8192,onError:()=>err('リクエストが大きすぎます。',413)}));
function delegate(env:Env,path:string,request:Request){
  return env.LIVE.get(env.LIVE.idFromName('school-winter-2026')).fetch(new Request('https://coordinator.internal'+path,request));
}
app.get('/api/state',c=>delegate(c.env,'/state',c.req.raw));
app.get('/api/reward',c=>delegate(c.env,'/reward',c.req.raw));
app.get('/api/ws',c=>{
  if(c.req.header('Upgrade')?.toLowerCase()!=='websocket')return err('WebSocket接続が必要です。',426);
  const origin=c.req.header('Origin');
  if(origin&&origin!==new URL(c.req.url).origin)return err('接続元が不正です。',403);
  return delegate(c.env,'/ws',c.req.raw);
});
app.patch('/api/groups/:id/card',c=>delegate(c.env,'/group/'+encodeURIComponent(c.req.param('id')),c.req.raw));
async function verifyPassword(expected:string,received:string){
  const hash=async(s:string)=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
  const [x,y]=await Promise.all([hash(expected),hash(received)]);let diff=0;
  for(let i=0;i<x.length;i++)diff|=x[i]^y[i];
  return diff===0;
}
app.on('GET', ['/admin', '/admin/', '/admin.html'], c => {
  c.header('Cache-Control', 'no-store');
  return c.html(adminPage);
});
app.use('/api/admin/*', async (c, next) => {
  const password = c.req.header('X-Admin-Password');
  if (!c.env.ADMIN_PASSWORD) return err('管理者用の設定がありません。', 503);
  if (!password || !await verifyPassword(c.env.ADMIN_PASSWORD, password)) {
    return err('管理者パスワードが違います。', 401);
  }
  await next();
});
app.post('/api/admin/test', c => {
  if (c.env.TEST_CONTROLS !== 'true') return err('対象が見つかりません。', 404);
  return delegate(c.env, '/admin/test', c.req.raw);
});
app.post('/api/admin/login', () => json({ok: true}));
app.put('/api/admin/second-card', c => delegate(c.env, '/admin/second-card', c.req.raw));
app.put('/api/admin/cmca', c => delegate(c.env, '/admin/cmca', c.req.raw));
app.put('/api/admin/qr',async c=>{
  return delegate(c.env,'/admin/qr',c.req.raw);
});
app.notFound(()=>err('存在しないAPIです。',404));
app.onError(()=>err('サーバーエラーです。',500));
export default app;
