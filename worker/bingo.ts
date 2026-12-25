// Card rules and reads. No Cloudflare runtime imports, so tests run these on Node's SQLite.
type GroupRow = {id:string;name:string;card_id:number;card_number:number;revision:number};
type MemberRow = {roster_key:string|null;id:number;group_id:string;name:string;role:'mentor'|'member'};
type MissionRow = {id:number;bingo_card_id:number;group_id:string;position:number;title:string;creator_id:number;completed_by:number|null;completed_at:string|null;created_at:string;updated_at:string};
type Operation = {cardNumber?:number;expectedRevision:number;action:'save'|'complete'|'undo'|'delete'|'shuffle';position?:number;title?:string;creatorId?:number;achieverId?:number};
export const jstDay = (now=Date.now()) => new Date(now+9*3600000).toISOString().slice(0,10);
const helpAllowed = (now=Date.now()) => jstDay(now)==='2027-01-08';
function isPosition(value:unknown):value is number { return typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<25; }
function validId(value:unknown):value is number { return typeof value==='number'&&Number.isInteger(value)&&value>0; }
function shuffleOrder(){
  const order=Array.from({length:25},(_,i)=>i);
  for(let i=24;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
  if(order.every((n,i)=>n===i)){[order[0],order[1]]=[order[1],order[0]]}
  return order;
}
export class Problem extends Error { status:number; constructor(status:number,message:string){super(message);this.status=status} }
function assert(ok:unknown,status:number,message:string): asserts ok {if(!ok)throw new Problem(status,message)};
export async function state(db:D1Database,now=Date.now(),secondCardPublished=false){
  const data=await db.batch([
    db.prepare('SELECT g.id,g.name,c.id AS card_id,c.card_number,c.revision FROM groups g JOIN bingo_cards c ON c.group_id=g.id WHERE c.card_number=1 OR (c.card_number=2 AND ?) ORDER BY g.id,c.card_number').bind(secondCardPublished ? 1 : 0),
    db.prepare('SELECT id,group_id,name,role,roster_key FROM members ORDER BY roster_key LIKE \'guest:%\', CASE role WHEN \'mentor\' THEN 0 ELSE 1 END,id'),
    db.prepare('SELECT m.* FROM missions m JOIN bingo_cards c ON c.id=m.bingo_card_id AND c.card_number IN (1,2) ORDER BY m.position')
  ]);
  const groups=data[0].results as unknown as GroupRow[],members=data[1].results as unknown as MemberRow[],missions=data[2].results as unknown as MissionRow[];
  const day=jstDay(now);
  const boards=groups.map(g=>{
    const people=members.filter(m=>m.group_id===g.id),rows=missions.filter(m=>m.bingo_card_id===g.card_id);
    const byId=new Map(people.map(m=>[m.id,m.name]));
    const cells=Array.from({length:25},()=>null as null|{id:number;title:string;author:string;creatorId:number;completedBy:string|null;completedAt:string|null});
    for(const row of rows)cells[row.position]={id:row.id,title:row.title,author:byId.get(row.creator_id)||'',creatorId:row.creator_id,completedBy:row.completed_by===null?null:byId.get(row.completed_by)||null,completedAt:row.completed_at};
    return {id:g.id,name:g.name,cardNumber:g.card_number,revision:g.revision,members:people.filter(m=>!m.roster_key?.startsWith('guest:')).map(({id,name,role})=>({id,name,role})),
      guestCreators:people.filter(m=>m.roster_key?.startsWith('guest:')).map(({id,name})=>({id,name})),missions:cells,completed:rows.filter(m=>m.completed_at!==null).map(m=>m.position),today:rows.filter(m=>m.completed_at&&jstDay(Date.parse(m.completed_at))===day).map(m=>m.position)};
  });
  return {
    serverNow:new Date(now).toISOString(),jstDay:day,helpAllowed:helpAllowed(now),
    groups:boards.filter(board=>board.cardNumber===1).map(board=>({
      ...board,
      secondCard:secondCardPublished ? boards.find(other=>other.id===board.id && other.cardNumber===2) : undefined
    }))
  };
}

export async function change(db:D1Database,groupId:string,raw:unknown,at=Date.now(),secondCardPublished=false){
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
  const now=new Date(at).toISOString();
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
      assert(member,400,'作成者を候補から選択してください。');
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
        assert(op.achieverId===current.creator_id||helpAllowed(at),403,'お助け達成は1月8日のみ可能です。');
        const member=await db.prepare("SELECT id FROM members WHERE id=? AND group_id=? AND (id=? OR COALESCE(roster_key,'') NOT LIKE 'guest:%')").bind(op.achieverId,groupId,current.creator_id).first();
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
