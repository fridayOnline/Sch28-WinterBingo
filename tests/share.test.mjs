import assert from 'node:assert/strict'
import test from 'node:test'
import '../public/share.js'
const {text,groupUrl}=globalThis.WinterBingoShare

test('テンプレートの文面', () => {
 assert.equal(text({group:'A班',achiever:'メンバーA',title:'早起きする',percent:48,bingos:2,season:0,url:'https://example.test/card-preview.html?group=A'}),
  'A班のメンバーAです！\n「早起きする」を達成しました！\nA班の達成率は48%、2ビンゴです🎁\n#冬休みビンゴ\nhttps://example.test/card-preview.html?group=A')
})
test('ミッション名は加工せずそのまま入る', () => {
 const title='本を\n「1冊」<script>読む</script>'
 assert.ok(text({group:'B班',achiever:'X',title,percent:0,bingos:0,season:0,url:'u'}).includes('「'+title+'」'))
})
test('季節ごとに絵文字が変わる', () => {
 const line=season=>text({group:'ピナ班',achiever:'X',title:'Y',percent:12,bingos:0,season,url:'u'}).split('\n')[2]
 assert.deepEqual([0,1,2].map(line),['🎁','⛄️','🎍'].map(e=>'ピナ班の達成率は12%、0ビンゴです'+e))
})
test('グループURL', () => {
 assert.equal(groupUrl,'https://www.facebook.com/groups/1316840703839594')
})

test('CMCA班の2枚目から共有する達成率は両カードを合算する', () => {
 const full = Array.from({length:25}, (_,i)=>i)
 const group = {id:'L',name:'CMCA班',completed:full,secondCard:{completed:[0]}}
 const {percentForPost} = globalThis.WinterBingoShare
 assert.equal(percentForPost(group,1),100)
 assert.equal(percentForPost(group,2),104)
 group.secondCard.completed=full
 assert.equal(percentForPost(group,2),200)
})
