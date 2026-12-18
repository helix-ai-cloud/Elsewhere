import { readFileSync } from 'node:fs'
import { runPage } from './chrome.mjs'
const result = await runPage(
  `<title>pending</title><script>
window.onerror=m=>document.title='error '+m
window.onunhandledrejection=e=>document.title='error '+e.reason
${readFileSync('bank.js', 'utf8')}
async function render(){
const bank=readBank(await (await fetch('/bank')).arrayBuffer())
const ctx=new OfflineAudioContext(2,44100*6,44100)
const missing=[]
for(let n=0;n<=128;n++){
 const p=bank.programs.get(n)
 if(!p?.regions.some(r=>Array.from({length:128},(_,j)=>j).some(j=>r.match(j,95))))missing.push(n)
}
const ids=[0,40,73,24,128,48]
ids.forEach((id,k)=>bank.play(ctx,ctx.destination,id,id===128?38:64,.75,k,.55,{release:.2,gain:1}))
ctx.startRendering().then(out=>{
 let rms=ids.map((_,k)=>{
 const samples=out.getChannelData(0).subarray(k*44100,k*44100+20000)
 return Math.round(Math.sqrt(samples.reduce((s,x)=>s+x*x,0)/samples.length)*10000)
 })
 document.title=JSON.stringify({missing,rms,count:bank.programs.size})
})
}
render()
</script>`,
  20000,
)
console.log(result)
const { missing, rms, count } = JSON.parse(result)
if (missing.length || Math.min(...rms) <= 0 || count !== 129) process.exitCode = 1
