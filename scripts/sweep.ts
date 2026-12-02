import { RepEngine } from '../src/lib/sensor/engine'
import { simulateSet, planSet } from '../src/lib/sensor/simulator'
let ok=0, tot=0; const errs:string[]=[]
let eccErr=0, conErr=0, romErr=0, n=0
for (let seed=1; seed<=40; seed++) for (const noise of [0.03,0.06,0.09]) {
  const cfg={touchAndGo:'bottom' as const,seed,noise,bias:0.02+seed%5*0.015,tiltDeg:seed%30,flipSign:seed%2===0,rate:seed%3===0?100:60}
  const plan=planSet(cfg); const e=new RepEngine(); let ended=false
  e.on(ev=>{if(ev.type==='setEnd')ended=true})
  for (const s of simulateSet(cfg)) e.push(s)
  const full=e.reps.filter(r=>!r.partial); tot++
  const good = ended && full.length===plan.length-1
  if (good) { ok++; full.forEach((r,i)=>{eccErr+=Math.abs((r.ecc??0)-plan[i].ecc);conErr+=Math.abs(r.con-plan[i].con);romErr+=Math.abs(r.rom-plan[i].rom)/plan[i].rom;n++}) }
  else errs.push(`seed ${seed} noise ${noise}: ${full.length}/${plan.length-1} ended=${ended}`)
}
console.log(`count ok ${ok}/${tot}`); console.log(`mean abs err ecc ${(eccErr/n).toFixed(3)}s con ${(conErr/n).toFixed(3)}s rom ${(100*romErr/n).toFixed(1)}%`); console.log(errs.slice(0,15).join('\n'))
