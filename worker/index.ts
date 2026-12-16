import adminPage from './admin.html';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { DurableObject } from 'cloudflare:workers';
import qrcode from 'qrcode-generator';
import { change, jstDay, Problem, state } from './bingo';

type Env = {
  DB: D1Database;
  LIVE: DurableObjectNamespace<BingoCoordinator>;
  ASSETS: Fetcher;
  ADMIN_PASSWORD?: string;
  REWARD_URL?: string;
  LOCAL_QR_PREVIEW?: string;
  TEST_CONTROLS?: string;
};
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

export class BingoCoordinator extends DurableObject<Env> {
  private tail:Promise<unknown>=Promise.resolve();
  private serialize<T>(run:()=>Promise<T>):Promise<T>{
    const next=this.tail.then(run,run);
    this.tail=next.catch(()=>{});
    return next;
  }
  // All app writes pass through this object, so one D1 read serves every client until the next write or JST date change.
  // shortcut: writes made outside it (wrangler d1 execute) show after the next write, the date change or an object restart.
  private cached?: Awaited<ReturnType<typeof state>>;
  private async snapshot() {
    const now = Date.now();
    if (this.cached?.jstDay !== jstDay(now)) this.cached = await state(this.env.DB, now);
    return {...this.cached, serverNow: new Date(now).toISOString(), qrPublished: await this.published(), testControls: this.env.TEST_CONTROLS === 'true',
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
      const tasks = [db.prepare('DELETE FROM missions')];
      if (body.action === 'midgame') {
        const {results: cards} = await db.prepare('SELECT id,group_id FROM bingo_cards WHERE card_number=1 ORDER BY group_id').all<{id:number;group_id:string}>();
        const {results: people} = await db.prepare('SELECT id,group_id FROM members ORDER BY id').all<{id:number;group_id:string}>();
        const now = new Date().toISOString();
        const yesterday = new Date(Date.now() - 86400000).toISOString();
        for (const [groupIndex, card] of cards.entries()) {
          // Half the groups have sample missions, with varied progress and completed lines.
          if (groupIndex % 2) continue;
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
      tasks.push(db.prepare('UPDATE bingo_cards SET revision=revision+1'));
      await db.batch(tasks);
    } else {
      return err('操作が不正です。');
    }
    this.notify();
    return json(await this.snapshot());
  }
  private async published(){return !!rewardUrl(this.env)&&await this.ctx.storage.get<boolean>('qrPublished')===true;}
  private notify(){
    this.cached=undefined;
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
          if(await change(this.env.DB,match[1],await request.json()))this.notify();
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
app.put('/api/admin/qr',async c=>{
  return delegate(c.env,'/admin/qr',c.req.raw);
});
app.notFound(()=>err('存在しないAPIです。',404));
app.onError(()=>err('サーバーエラーです。',500));
export default app;
