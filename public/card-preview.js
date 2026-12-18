(async()=>{
const root=document.documentElement,grid=document.getElementById('grid'),progress=document.getElementById('progress'),msg=document.getElementById('message'),bingoLabel=document.getElementById('bingoLabel'),pct=document.getElementById('percentage'),count=document.getElementById('count');
const loadState=document.getElementById('loadState'),main=document.getElementById('winter-bingo-preview');
const live=window.WinterBingoLive;
try{await live.ready}catch{loadState.textContent='読み込みに失敗しました。';const retry=document.createElement('button');retry.textContent='再読み込み';retry.className='action';retry.onclick=()=>location.reload();loadState.append(' ',retry);return}
const groupId=new URLSearchParams(location.search).get('group')||live.groups()[0]?.id;
let cardNumber=1;
let board=live.read(groupId);
if(!board){loadState.textContent='班が見つかりません。';const back=document.createElement('a');back.href='/#groups';back.textContent=' ビンゴカード一覧に戻る';loadState.append(back);return}
const seed={name:board.name,members:board.members.map(m=>m.name)};
document.getElementById('groupName').textContent=seed.name;
const lines=[...Array.from({length:5},(_,r)=>Array.from({length:5},(_,c)=>r*5+c)),...Array.from({length:5},(_,c)=>Array.from({length:5},(_,r)=>r*5+c)),[0,6,12,18,24],[4,8,12,16,20]];
const colors={
 christmas:{date:'12.18–12.25　Christmas',bg:'#fff0dc',paper:'#fffaf0',paperTop:'#fffdf5',ink:'#17583a',main:'#17613e',edge:'#104c30',light:'#408357',accent:'#c62e2c',gold:'#e6b44f',empty:'#e9d8bf',line:'#cab691',shadow:'#ae936947',bingoSurface:'#F4E6C2',revealBg:'#E4BD85'},
 eve:{date:'12.26–12.31　New Year’s Eve',bg:'#e6edf2',paper:'#f5f8fa',paperTop:'#ffffff',ink:'#20384e',main:'#29485f',edge:'#193448',light:'#55778e',accent:'#54738b',gold:'#d8b268',empty:'#ced9df',line:'#a8b9c3',shadow:'#82929c55',bingoSurface:'#e4e3dc',revealBg:'#B4CDD9'},
 newyear:{date:'01.01–01.08　New Year',bg:'#fff4e5',paper:'#fffaf1',paperTop:'#fffdf7',ink:'#304c3e',main:'#b62f30',edge:'#812226',light:'#d15b56',accent:'#9b292a',gold:'#c9aa60',empty:'#eddfcf',line:'#d5c5b4',shadow:'#b09b8855',bingoSurface:'#f6e8d0',revealBg:'#E7C79A'}
};
let items=board.missions,completed=new Set(board.completed),today=new Set(board.today),achievers={},busy=false,cycle=0,tasks=[],revision=board.revision,pendingSync=false;
function loadBoard(){
 const group=live.read(groupId);
 if(cardNumber===2&&(!live.state().secondCardPublished||!group.secondCard))cardNumber=1;
 board=cardNumber===2?{...group,...group.secondCard}:group;
 items=board.missions;completed=new Set(board.completed);today=new Set(board.today);
 achievers=Object.fromEntries(items.flatMap((m,i)=>m?.completedBy?[[i,m.completedBy]]:[]));
 seed.members=board.members.map(m=>m.name);revision=board.revision;
}
loadBoard();
const cardTurner=document.getElementById('cardTurner'),cardFront=document.getElementById('cardFront'),cardBack=document.getElementById('cardBack'),flipCard=document.getElementById('flipCard'),shuffleButton=document.getElementById('shuffle');
const cardSwitch=document.getElementById('cardSwitch');
const cardButtons=[...document.querySelectorAll('[data-card]')];
let qrPublished=false,flipped=false,flipTimer,qrRequest=0,qrLoading=false;
function syncControls(){
 const frontLocked=busy||flipped;
 viewButtons.forEach(b=>b.disabled=frontLocked);
 shuffleButton.disabled=frontLocked;
 cardButtons.forEach(button=>button.disabled=busy);
 flipCard.disabled=busy;
 dialog.querySelectorAll('button,textarea,select').forEach(el=>el.disabled=busy);
}
// Keep the card inside its scroll container while perspective enlarges the near edge.
let flipMotion;
function animateFlip(toBack, immediate) {
 if (immediate || matchMedia('(prefers-reduced-motion: reduce)').matches) {
   flipMotion?.cancel();
   flipMotion = undefined;
   return;
 }
 if (flipMotion?.playState === 'running') {
   flipMotion.reverse();
   return;
 }
 const frames = [
   {transform:'scale(1) rotateY(0deg)', offset:0},
   {transform:'scale(.82) rotateY(0deg)', offset:.2},
   {transform:'scale(.82) rotateY(180deg)', offset:.8},
   {transform:'scale(1) rotateY(180deg)', offset:1}
 ];
 flipMotion = cardTurner.animate(frames.map(frame => ({...frame, easing:'ease-in-out'})), {
   duration:600, direction:toBack ? 'normal' : 'reverse'
 });

}
function flip(toBack,immediate=false){
 if(toBack&&!qrPublished)return;
 clearTimeout(flipTimer);
 flipped=toBack;
 if(toBack)cardBack.hidden=false;
 animateFlip(toBack,immediate);
 cardTurner.classList.toggle('flipped',toBack);
 cardFront.inert=toBack;cardFront.setAttribute('aria-hidden',String(toBack));
 cardBack.inert=!toBack;cardBack.setAttribute('aria-hidden',String(!toBack));
 flipCard.textContent=toBack?'表に戻す':'カードを裏返す';flipCard.setAttribute('aria-pressed',String(toBack));
 syncControls();
 if(!toBack&&!qrPublished){if(immediate)cardBack.hidden=true;else flipTimer=setTimeout(()=>{if(!qrPublished&&!flipped)cardBack.hidden=true},600)}
}
async function applyQr(published){
 if(published){
   if(qrPublished||qrLoading)return;
   qrLoading=true;const stamp=++qrRequest;
   try{
     const reward=await live.request('/api/reward');
     if(stamp!==qrRequest||!live.state().qrPublished)return;
     const qr=document.getElementById('rewardQr');qr.src=reward.image;
     document.getElementById('rewardLink').href=reward.url;
     document.getElementById('rewardTextLink').href=reward.url;
     qrPublished=true;flipCard.hidden=false;cardBack.hidden=false;
   }catch{ /* Stay hidden until a later state synchronization. */ }
   finally{if(stamp===qrRequest)qrLoading=false}
 }else{
   ++qrRequest;qrLoading=false;qrPublished=false;flipCard.hidden=true;
   if(flipped)flip(false,true);
   cardBack.hidden=true;
   document.getElementById('rewardQr').removeAttribute('src');
   document.getElementById('rewardLink').removeAttribute('href');
   document.getElementById('rewardTextLink').removeAttribute('href');
 }
}
flipCard.addEventListener('click',()=>{if(!busy&&qrPublished)flip(!flipped)});
const dialog=document.getElementById('missionDialog'),dialogTitle=document.getElementById('dialogTitle'),dialogContent=document.getElementById('dialogContent'),dialogStatus=document.getElementById('dialogStatus');
function refreshBoard(){
 if(!live.read(groupId)){location.replace('/#groups');return}
 applyQr(live.state().qrPublished);
 if(cardNumber===2&&!live.state().secondCardPublished&&!busy){
   closeModal();clear();cardNumber=1;flip(false,true);setView('art');
 }
 if(busy||dialog.open){pendingSync=true;return}
 pendingSync=false;loadBoard();render();
}
window.addEventListener(live.signal,refreshBoard);
dialog.addEventListener('close',()=>{if(pendingSync&&!busy)refreshBoard()});
dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
async function commit(op){
 if(busy)return false;
 lock(true);
 try{
   await live.mutate(groupId,{...op,cardNumber,expectedRevision:revision});
   loadBoard();pendingSync=false;return true;
 }catch(e){
   if(e.status===409){
     closeModal();loadBoard();render();msg.textContent=e.message;
   }else if(dialog.open)dialogStatus.textContent=e.message;
   else msg.textContent=e.message;
   lock(false);return false;
 }
}
cardButtons.forEach(button=>button.addEventListener('click',()=>{
 if(busy)return;
 const next=Number(button.dataset.card);
 if(next===cardNumber||(next===2&&!live.state().secondCardPublished))return;
 closeModal();clear();cardNumber=next;flip(false,true);loadBoard();setView('art');render();
 msg.textContent=cardNumber+'枚目を表示しています。';
}));
const helpAllowed=()=>live.state().helpAllowed;
const viewSwitch=document.querySelector('.card-view-switch');
const cells=[],bars=[],viewButtons=[...document.querySelectorAll('[data-view]')];
function setView(view){
 grid.classList.toggle('mission-view',view==='mission');
 viewButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===view)));
}
viewButtons.forEach(b=>b.addEventListener('click',()=>{if(!busy)setView(b.dataset.view)}));
let themeKey="christmas";
function updateArt(){document.getElementById('boardArt').src=live.art(groupId,['christmas','eve','newyear'].indexOf(themeKey))}
const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const queue=(fn,ms)=>{let stamp=cycle, id=setTimeout(()=>{if(stamp===cycle)fn()},reduce()?1:ms);tasks.push(id)};
const currentLines=()=>lines.map((line,i)=>line.every(p=>completed.has(p))?i:-1).filter(i=>i!==-1);
function label(i){const m=items[i];return m?m.title+'、'+m.author+'、'+(completed.has(i)?'達成済み':'未達成')+'。詳細を開く':'未登録。ミッションを登録する'}
for(let i=0;i<25;i++){
 const p=document.createElement('span');progress.append(p);bars.push(p);
 const el=document.createElement('button');el.className='slot';el.type='button';el.dataset.cell=i;el.innerHTML='<span class="socket"></span><span class="block"><span class="face"><span class="mission"></span><span class="member"></span><span class="cell-status" aria-hidden="true">✓ 達成済み</span></span></span><span class="empty-label" aria-hidden="true"><b>+</b><span>登録する</span></span>';
 el.addEventListener('click',()=>{if(!busy&&!flipped)openMission(i)});grid.append(el);cells.push(el);
}
function render(){
 cardSwitch.hidden=!live.state().secondCardPublished;
 cardButtons.forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.card)===cardNumber)));
 viewSwitch.hidden=completed.size===0;
 if(viewSwitch.hidden)setView('art');
 grid.classList.toggle('all-complete',completed.size===25);
 const inBingo=new Set(currentLines().flatMap(n=>lines[n]));
 for(let i=0;i<25;i++){
   const el=cells[i],m=items[i];el.classList.toggle('in-bingo',inBingo.has(i));el.classList.toggle('complete',completed.has(i));el.classList.toggle('empty',!m);el.classList.toggle('needs-registration',!m&&live.state().jstDay>='2026-12-19');
   el.querySelector('.mission').textContent=m?.title||'';el.querySelector('.member').textContent=m?.author||'';
   el.setAttribute('aria-label',label(i)+(inBingo.has(i)?'、ビンゴ成立済み':''));
   bars[i].className=i<completed.size-today.size?'old':i<completed.size?'today':'';
 }
 pct.textContent=completed.size*4+'%';count.textContent=completed.size+' / 25 達成';bingoLabel.textContent=currentLines().length+' BINGO';progress.setAttribute('aria-valuenow',completed.size*4)
}
function lock(on){
 busy=on;syncControls();grid.setAttribute('aria-busy',String(on));if(!on&&pendingSync&&!dialog.open)refreshBoard();
}
function clear(){cycle++;tasks.forEach(clearTimeout);tasks=[];cells.forEach(el=>{el.classList.remove('animating','filling','restoring','flash','reveal');el.style.removeProperty('--flash-delay')});bingoLabel.classList.remove('celebrate');lock(false)}
async function shuffleBoard(){
 if(busy||flipped)return;
 if(!await commit({action:'shuffle'}))return;
 closeModal();render();lock(false);grid.classList.remove('shuffled');void grid.offsetWidth;grid.classList.add('shuffled');
 msg.textContent='マスをシャッフルしました。';
}
shuffleButton.addEventListener('click',()=>{
 if(busy||flipped)return;
 show('マスをシャッフルする',node('p','ミッションと達成状態をそのままに、25マスの位置をランダムに入れ替えます。ビンゴのライン数が変わることがあります。'),actionRow(action('キャンセル',closeModal),action('シャッフルする',shuffleBoard,'primary')));
});
function flash(newLines,onFinish){let each=new Set(newLines.flatMap(n=>lines[n]));let i=0;each.forEach(n=>{let el=cells[n];el.classList.remove('flash');el.style.setProperty('--flash-delay',Math.min(i++*38,180)+'ms');el.classList.add('flash')});bingoLabel.classList.add('celebrate');msg.textContent=completed.size===25?'全マス達成！ 絵が完成しました！':'BINGO!　新しいラインが完成！';queue(()=>{each.forEach(n=>cells[n].classList.remove('flash'));bingoLabel.classList.remove('celebrate');onFinish()},780)}
async function toggle(i,achiever=items[i]?.author){
 if(busy||!items[i])return false;
 const el=cells[i],before=currentLines(),wasDone=completed.has(i),oldRev=revision,missionId=items[i].id;
 const selectedCard=cardNumber;
 const percentBefore=window.WinterBingoShare.percentForPost(live.read(groupId),cardNumber);
 const achieverId=board.members.find(m=>m.name===achiever)?.id;
 if(!await commit({action:wasDone?'undo':'complete',position:i,achieverId}))return false;
 closeModal();
 if(revision!==oldRev+1){render();lock(false);return true}
 if(wasDone){
   el.classList.remove('reveal');el.classList.add('animating','restoring');render();msg.textContent='達成を取り消しました。';
   queue(()=>{el.classList.remove('animating','restoring');lock(false)},290);return true;
 }
 if(cardNumber!==selectedCard||items[i]?.id!==missionId||!completed.has(i)){render();lock(false);return true}
 const percentAfter=window.WinterBingoShare.percentForPost(live.read(groupId),cardNumber);
 const title=items[i].title;
 function celebrate(){
   lock(false);
   if(cardNumber!==selectedCard||items[i]?.id!==missionId||!completed.has(i))return;
   offerShare(missionId);
   const values=node('p','','completion-values');
   values.append(node('strong',percentBefore+'%'),node('span','→'),node('strong',percentAfter+'%'));
   values.setAttribute('aria-hidden','true');
   el.focus({preventScroll:true});
   show('🎉目標達成！🎉',node('p','達成率'),values,node('p','目標『'+title+'』を達成！','completion-mission'));
   dialog.classList.add('completion-dialog');
   dialog.setAttribute('aria-description','達成率、'+percentBefore+'パーセントから'+percentAfter+'パーセント');
   document.getElementById('closeDialog').textContent='✖︎閉じる';
   dialog.addEventListener('close',()=>{
     dialog.classList.remove('completion-dialog');dialog.removeAttribute('aria-description');
     document.getElementById('closeDialog').textContent='×';
     if(cardNumber===selectedCard)el.focus();
   },{once:true});
 }
 el.classList.add('animating','filling');
 queue(()=>{el.classList.remove('animating','filling');render();msg.textContent='ミッション達成！';el.classList.add('reveal');queue(()=>el.classList.remove('reveal'),190);
 const newLines=currentLines().filter(x=>!before.includes(x));if(newLines.length)flash(newLines,celebrate);else celebrate()},430);
 return true;
}
// Modal flow. All text from a mission is assigned through textContent, never HTML.
function node(tag,text='',className=''){
 const el=document.createElement(tag);if(className)el.className=className;if(text)el.textContent=text;return el;
}
function action(text,handler,kind=''){
 const b=node('button',text,kind);b.type='button';b.addEventListener('click',handler);return b;
}
function actionRow(...buttons){const row=node('div','','dialog-actions');row.append(...buttons);return row}
function show(title,...children){
 dialogTitle.textContent=title;dialogStatus.textContent='';dialogContent.replaceChildren(...children);
 if(!dialog.open)dialog.showModal();
 // Focus the heading on detail/confirm and the first field in forms; native dialog traps focus.
 const field=dialogContent.querySelector('textarea,select');(field||document.getElementById('closeDialog')).focus();
}
function closeModal(){if(dialog.open)dialog.close()}
document.getElementById('closeDialog').addEventListener('click',()=>{if(!busy)closeModal()});
dialog.addEventListener('click',e=>{if(!busy&&e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeModal()}});
function memberSelect(value,placeholder){
 const select=node('select');select.required=true;
 if(placeholder){const opt=node('option',placeholder);opt.value='';opt.disabled=true;select.append(opt)}
 for(const name of seed.members){const opt=node('option',name);opt.value=name;select.append(opt)}
 select.value=value||'';return select;
}
function field(label,control){const container=node('label','','dialog-field');container.append(node('span',label),control);return container}
function detailMeta(i){
 const body=node('div','','dialog-meta');body.append(node('div','作成者：'+items[i].author));
 if(completed.has(i)){body.append(node('div','✓ 達成済み','done'))}
 else body.append(node('div','未達成'));
 return body;
}
function openMission(i){
 if(!items[i])return openEditor(i);
 const done=completed.has(i),missionId=items[i].id;
 show('ミッション',node('h3',items[i].title,'dialog-mission'),detailMeta(i),
   ...(done?[actionRow(action('Facebookに共有',()=>openShare(missionId)))]:[]),
   actionRow(action('編集する',()=>openEditor(i)),action(done?'達成を取り消す':'達成する',()=>confirmCompletion(i),done?'danger':'primary')));
}
// The next message replaces this button, so it only offers the latest completion.
function offerShare(missionId){msg.append(' ',action('Facebookに共有',()=>openShare(missionId),'action'))}
// Missions are found by id: a shuffle or undo on another device can change what a cell holds.
function openShare(missionId){
 if(busy)return;
 if(pendingSync){pendingSync=false;loadBoard();render()}
 const i=items.findIndex(m=>m?.id===missionId);
 if(!completed.has(i)){closeModal();msg.textContent='このミッションは、いま達成済みではありません。';return}
 const post=node('textarea');post.rows=7;
 post.value=window.WinterBingoShare.text({group:seed.name,achiever:achievers[i]||items[i].author,title:items[i].title,percent:window.WinterBingoShare.percentForPost(live.read(groupId),cardNumber),
   bingos:currentLines().length,season:season.calendarMode(),url:location.origin+season.url('/card-preview.html',{group:groupId},{archive:null})});
 const copy=async()=>{
   try{await navigator.clipboard.writeText(post.value);dialogStatus.textContent='コピーしたよ！'}
   catch{post.select();dialogStatus.textContent='文章を選択したよ。長押し（またはCtrl/⌘+C）でコピーしてね！'}
 };
 // Open in the same click without waiting for the copy, or browsers block the new tab.
 const open=()=>{copy();window.open(window.WinterBingoShare.groupUrl,'_blank','noopener')};
 show('Facebookに共有',field('投稿する文章（自由に書き換えられるよ！）',post),node('p','コピーした文章をグループの入力欄に貼り付けてね！','dialog-note'),actionRow(action('内容をコピー',copy),action('グループを開く ↗',open,'primary')));
}
function openEditor(i){
 const previous=items[i],form=node('form','','dialog-form');
 const title=node('textarea');title.required=true;title.maxLength=120;title.placeholder='例：冬休み中に本を1冊読む';title.value=previous?.title||'';
 const author=memberSelect(previous?.author,'作成者を選択');
 form.append(field('ミッション',title),field('作成者',author));
 if(previous&&completed.has(i))form.append(node('p','内容や作成者を変更すると、達成済みから未達成に戻ります。','dialog-note dialog-warning'));
 const submit=node('button',previous?'保存する':'登録する','primary');submit.type='submit';
 form.append(actionRow(action(previous?'戻る':'キャンセル',()=>previous?openMission(i):closeModal()),submit));
 if(previous){
   const remove=action('ミッションを削除',()=>show('ミッションを削除',node('p','このマスを未登録に戻します。よろしいですか？'),actionRow(action('戻る',()=>openEditor(i)),action('削除する',async()=>{if(await commit({action:'delete',position:i})){render();closeModal();lock(false);msg.textContent='ミッションを削除しました。'}},'danger'))));
   form.append(actionRow(remove));
 }
 form.addEventListener('submit',async e=>{
   e.preventDefault();const text=title.value.trim(),name=author.value;
   if(!text){title.setCustomValidity('ミッションを入力してください。');title.reportValidity();return}
   if(!seed.members.includes(name))return;
   if(previous&&previous.title===text&&previous.author===name){openMission(i);return}
   const creatorId=board.members.find(m=>m.name===name)?.id;
   if(!await commit({action:'save',position:i,title:text,creatorId}))return;
   render();closeModal();lock(false);msg.textContent=previous?'ミッションを更新しました。':'ミッションを登録しました。';
 });
 title.addEventListener('input',()=>title.setCustomValidity(''));
 show(previous?'ミッションを編集':'ミッションを登録',form);
}
function confirmCompletion(i){
 const done=completed.has(i);
 const parts=[node('h3',items[i].title,'dialog-mission'),node('p',done?'このミッションの達成を取り消しますか？':'このミッションを達成済みにしますか？')];
 let select;
 if(!done&&helpAllowed()){
   select=memberSelect(items[i].author);parts.push(field('達成者',select),node('p','同じ班のメンバーがお助け達成した場合は、実際の達成者を選んでください。','dialog-note'));
 }
 parts.push(actionRow(action('戻る',()=>openMission(i)),action(done?'取り消す':'達成する',()=>{toggle(i,select?.value||items[i].author)},done?'danger':'primary')));
 show(done?'達成の取り消し':'達成の確認',...parts);
}

const season=window.WinterBingoSeason,themeKeys=['christmas','eve','newyear'];
let selection=season.resolve(location.search);
function applyTheme(){
 const mode=selection.mode;
 themeKey=themeKeys[mode];
 document.getElementById('brandIcon').src='/icons/'+['gift','snowman','kadomatsu'][mode]+'.png';
 document.querySelector('.logo').href=season.url('/#groups',{},selection);
 updateArt();
 const data=colors[themeKey];
 Object.entries(data).forEach(([k,v])=>{if(k!=='date')root.style.setProperty('--'+k.replace('paperTop','paper-top').replace('bingoSurface','bingo-surface').replace('revealBg','reveal-bg'),v)});
 document.getElementById('season').textContent='12.18 – 01.08  ('+['Christmas','New Year’s Eve','New Year'][mode]+')';
}
season.watch(next=>{selection=next;applyTheme()});
updateArt();render();applyQr(live.state().qrPublished);
main.hidden=false;loadState.hidden=true;
})();
