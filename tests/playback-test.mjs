import { readFileSync } from 'node:fs'
import { runPage } from './chrome.mjs'
import { score } from './fixture.mjs'
const read = (p) => readFileSync(p, 'utf8')
const page = read('index.html').split('<script src=')[0]
const title = await runPage(
  page +
    `<script>
window.onerror=m=>document.title='ERROR '+m
let calls=0,searches=0,reused=false;window.fetch=async (path,opts)=>{
 if(path==='/research'){searches++;return {json:async()=>({status:'引用来源',summary:'资料',sources:[{title:'来源',url:'https://example.org'}]})}}
 if(path==='/compose'&&JSON.parse(opts.body).part>0&&JSON.parse(opts.body).reference==='资料')reused=true
 return ({ok:true,json:async()=>path==='/mode'?{auto:true,base:'https://example.org',model:'mock',canSearch:true,version:5}:(++calls,${JSON.stringify(score)})})}
</script>` +
    ['land', 'music', 'settings'].map((f) => '<script>' + read(f + '.js') + '</script>').join('') +
    `<script>
setTimeout(()=>{
 btn.click()
 setTimeout(async()=>{
 const state=active&&end>0?"已排程":statusLine.textContent
 btn.click()
 const paused=statusLine.textContent
 btn.click()
 $('#web').checked=true;begin('火山')
 const held=queue[0].finish>ctx.currentTime
 await new Promise(r=>setTimeout(r,50))
 const second=queue.at(-1)
 const overlap=second.start<queue[0].finish
 const styles=second.score.instruments.map(i=>i.name)
 const duration=Math.round((second.finish-second.start)*100)/100
 latency.push(15);queue=queue.filter(x=>x===second);end=second.finish
 update()
 await new Promise(r=>setTimeout(r,40))
 const contiguous=queue.at(-1).start===second.finish
 const delayed=queue.at(-1)
 delayed.finish=end=ctx.currentTime+.6
 controller=new AbortController()
 update()
 const bridged=queue.at(-1).bridge&&queue.at(-1).start===delayed.finish
 const refs=searches===1&&reused&&!!$("#sources a")
 preview.click()
 document.title=[state,paused,...styles,held,overlap,duration,contiguous,bridged,refs,statusLine.textContent,tracks.length].join('/')
 },300)
},50)
</script>`,
  1200,
)
console.log(title)
if (title !== '已排程/已暂停/冰弦/砂/银管/true/true/5.04/true/true/true/正在试听回谱/4')
  process.exitCode = 1
