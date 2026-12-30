import type {Data,Order} from './session.ts'
import {activeQuote,passport} from './orders.ts'
import type {Unit} from './costing.ts'
export type TaskKind='Baking'|'Decorating'
export type ProductionTask={id:string;kind:TaskKind;day:string;start:string;hours:number}
export type ProductionPlan={tasks:ProductionTask[]}
export type StockUnit='g'|'ml'|'each'
export type StockItem={id:string;name:string;unit:StockUnit;quantity:number;threshold:number}
export type StockMovement={id:string;at:string;itemId:string;name:string;unit:StockUnit;delta:number;reason:string;orderId?:string}
export type Material={key:string;name:string;unit:StockUnit;quantity:number}
export function inventorySeed():StockItem[]{return [
 {id:'flour',name:'Cake flour',unit:'g',quantity:2500,threshold:1000},
 {id:'butter',name:'Butter',unit:'g',quantity:600,threshold:500},
 {id:'sugar',name:'Sugar',unit:'g',quantity:1800,threshold:500},
 {id:'eggs',name:'Eggs',unit:'each',quantity:12,threshold:6}]}
export const inventoryOf=(d:Data)=>d.inventory??inventorySeed()
export const ovenLimit=(d:Data)=>d.ovenCapacity??Math.min(6,d.capacity)
const round=(n:number)=>Math.round(n*1000)/1000
const sum=(a:number,b:number)=>round(a+b)
export const booked=(o:Order)=>['Confirmed','In production','Ready','Delivered'].includes(o.status)
function time(h:string){const m=/^(\d{2}):(\d{2})$/.exec(h);if(!m||Number(m[1])>23||Number(m[2])>59)throw Error('Choose a valid task start time.');return Number(m[1])*60+Number(m[2])}
function date(d:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d+'T00:00:00Z'))||new Date(d+'T00:00:00Z').toISOString().slice(0,10)!==d)throw Error('Choose a valid production date.');return d}
function hour(h:number){if(!Number.isFinite(h)||h<.25||h>24||Math.abs(h*4-Math.round(h*4))>1e-8)throw Error('Production hours must be in 15-minute increments.');return h}
export function validatePlan(o:Order,plan:ProductionPlan){
 const tasks=plan.tasks;if(!tasks.length||tasks.length>20)throw Error('Add between 1 and 20 production tasks.')
 const seen=new Set<string>();let total=0
 const schedule=tasks.map(t=>{if(!['Baking','Decorating'].includes(t.kind)||!t.id||seen.has(t.id))throw Error('Invalid task.');seen.add(t.id);const from=time(t.start),end=from+hour(t.hours)*60;date(t.day);if(end>1440)throw Error('A task cannot cross midnight.');const finish=t.day+'T'+String(Math.floor(end/60)).padStart(2,'0')+':'+String(end%60).padStart(2,'0');if(t.day>o.due.slice(0,10)||(t.day===o.due.slice(0,10)&&finish>o.due))throw Error('Production must finish before handover.');total+=t.hours;return {...t,from,end}}).sort((a,b)=>a.day.localeCompare(b.day)||a.from-b.from)
 if(Math.abs(total-o.hours)>1e-8)throw Error('Scheduled task hours must equal the approved order estimate ('+o.hours+'h).')
 for(let i=1;i<schedule.length;i++)if(schedule[i-1].day===schedule[i].day&&schedule[i-1].end>schedule[i].from)throw Error('Production tasks overlap.')
 const b=schedule.filter(t=>t.kind==='Baking'),deco=schedule.filter(t=>t.kind==='Decorating')
 if(b.length&&deco.length){const last=b.at(-1)!,first=deco[0];if(last.day>first.day||(last.day===first.day&&last.end>first.from))throw Error('Complete baking before decorating.')}
 return plan
}
export type DayLoad={day:string;labour:number;oven:number;unplanned:number;orders:number}
export function allocation(o:Order):{day:string;labour:number;oven:number;unplanned:number}[]{
 if(!booked(o))return []
 if(o.production?.tasks.length)return o.production.tasks.map(t=>({day:t.day,labour:t.hours,oven:t.kind==='Baking'?t.hours:0,unplanned:0}))
 // Conservative fallback reserves all estimated labour on handover day, with half as estimated oven use.
 return [{day:o.due.slice(0,10),labour:o.hours,oven:Math.min(o.hours,Math.ceil(o.hours*2)/4),unplanned:o.hours}]
}
export function loads(d:Data):DayLoad[]{
 const map=new Map<string,DayLoad>();for(const o of d.orders){const touched=new Set<string>();for(const a of allocation(o)){const row=map.get(a.day)??{day:a.day,labour:0,oven:0,unplanned:0,orders:0};row.labour=sum(row.labour,a.labour);row.oven=sum(row.oven,a.oven);row.unplanned=sum(row.unplanned,a.unplanned);if(!touched.has(a.day)){row.orders++;touched.add(a.day)}map.set(a.day,row)}}return [...map.values()].sort((a,b)=>a.day.localeCompare(b.day))
}
export function checkCapacity(before:Data,after:Data){
 const old=new Map(loads(before).map(l=>[l.day,l]));for(const l of loads(after)){const p=old.get(l.day);if(l.labour>after.capacity&&l.labour>(p?.labour??0)+1e-8)throw Error(l.day+': labour capacity exceeded ('+l.labour+' / '+after.capacity+'h). Revise the plan or handover.');if(l.oven>ovenLimit(after)&&l.oven>(p?.oven??0)+1e-8)throw Error(l.day+': oven capacity exceeded ('+l.oven+' / '+ovenLimit(after)+'h). Revise the plan.')}
}
export function checkTaskConflicts(orders:Order[],o:Order){
 if(!o.production)return
 // A single active worker/oven cannot have two overlapping scheduled tasks.
 for(const t of o.production.tasks){const a=time(t.start),b=a+t.hours*60;for(const other of orders){if(other.id===o.id||!booked(other))continue;for(const u of other.production?.tasks??[]){const c=time(u.start),e=c+u.hours*60;if(t.day===u.day&&a<e&&c<b)throw Error('Task conflicts with '+other.id+' on '+t.day+' at '+u.start+'.')}}}
}
export function setCapacity(d:Data,capacity:number,oven:number):Data{
 if(!Number.isFinite(capacity)||capacity<1||capacity>24||!Number.isFinite(oven)||oven<.25||oven>capacity||capacity*4%1||oven*4%1)throw Error('Use quarter-hour limits; oven hours cannot exceed labour hours.')
 for(const l of loads(d)){if(l.labour>capacity||l.oven>oven)throw Error('Existing booking load on '+l.day+' exceeds the proposed limits.')}
 return {...d,capacity,ovenCapacity:oven}
}
export const materialKey=(name:string,unit:StockUnit)=>name.trim().replace(/\s+/g,' ').toLowerCase()+'|'+unit
function qty(value:number,unit:StockUnit,allowZero=true){
 if(!Number.isFinite(value)||value<0||(!allowZero&&value===0)||value>100000000||Math.abs(value-round(value))>1e-8||(unit==='each'&&!Number.isInteger(value)))throw Error('Invalid stock quantity. Counted items require whole numbers.')
 return round(value)
}
function convert(q:number,u:Unit):{unit:StockUnit;quantity:number}{
 switch(u){case'kg':return {unit:'g',quantity:q*1000};case'L':return{unit:'ml',quantity:q*1000};case'g':case'ml':case'each':return{unit:u,quantity:q};default:throw Error('Unknown ingredient unit.')}
}
export function materials(o:Order):Material[]{
 const draft=activeQuote(o)?.cost?.draft;if(!draft)return []
 const map=new Map<string,Material>();for(const line of draft.lines){const x=convert(line.usedQty,line.usedUnit);const k=materialKey(line.name,x.unit),old=map.get(k);map.set(k,{key:k,name:line.name,unit:x.unit,quantity:sum(old?.quantity??0,x.quantity)})}
 return [...map.values()].map(m=>({...m,quantity:m.unit==='each'?Math.ceil(m.quantity*(1+draft.wastePercent/100)-1e-9):Math.ceil(m.quantity*(1+draft.wastePercent/100)*1000-1e-8)/1000}))
}
export function reservations(d:Data):Material[]{const map=new Map<string,Material>();for(const o of d.orders){if(o.status!=='Confirmed')continue;for(const m of materials(o)){const old=map.get(m.key);map.set(m.key,{...m,quantity:sum(old?.quantity??0,m.quantity)})}}return [...map.values()]}
export function stockOverview(d:Data){
 const reserved=new Map(reservations(d).map(m=>[m.key,m]));const stock=inventoryOf(d)
 const rows=stock.map(item=>{const key=materialKey(item.name,item.unit),r=reserved.get(key)?.quantity??0;reserved.delete(key);return {...item,key,reserved:r,available:Math.max(0,round(item.quantity-r)),shortage:Math.max(0,round(r-item.quantity)),low:item.quantity-r<=item.threshold}})
 const missing=[...reserved.values()].map(m=>({...m,shortage:m.quantity}))
 return {rows,missing,shopping:[...rows.filter(x=>x.shortage>0).map(x=>({key:x.key,name:x.name,unit:x.unit,quantity:x.shortage})),...missing.map(x=>({key:x.key,name:x.name,unit:x.unit,quantity:x.shortage}))]}
}
export function addStock(d:Data,item:StockItem):Data{
 const name=item.name.trim().replace(/\s+/g,' ');if(!name||name.length>80||!['g','ml','each'].includes(item.unit)||inventoryOf(d).some(x=>x.id===item.id||materialKey(x.name,x.unit)===materialKey(name,item.unit)))throw Error('Ingredient name and unit must be unique.')
 const quantity=qty(item.quantity,item.unit),threshold=qty(item.threshold,item.unit)
 return {...d,inventory:[...inventoryOf(d),{...item,name,quantity,threshold}],stockMovements:quantity?[{id:crypto.randomUUID(),at:new Date().toISOString(),itemId:item.id,name,unit:item.unit,delta:quantity,reason:'Opening stock'},...(d.stockMovements??[])]:d.stockMovements}
}
export function adjustStock(d:Data,id:string,delta:number,reason:string,orderId?:string):Data{
 const item=inventoryOf(d).find(x=>x.id===id);if(!item)throw Error('Ingredient no longer exists.')
 if(!reason.trim()||reason.length>200||!Number.isFinite(delta)||delta===0)throw Error('Enter an adjustment and a reason.')
 qty(Math.abs(delta),item.unit,false);const newQty=qty(round(item.quantity+delta),item.unit)
 return {...d,inventory:inventoryOf(d).map(x=>x.id===id?{...x,quantity:newQty}:x),stockMovements:[{id:crypto.randomUUID(),at:new Date().toISOString(),itemId:id,name:item.name,unit:item.unit,delta,reason:reason.trim(),orderId},...(d.stockMovements??[])]}
}
export function consumeMaterials(d:Data,o:Order):Data{
 const list=materials(o),stock=inventoryOf(d);let next=d
 for(const m of list){const item=stock.find(x=>materialKey(x.name,x.unit)===m.key);if(!item||item.quantity+1e-8<m.quantity)throw Error('Insufficient '+m.name+' for production. Receive stock in Ingredients first.')}
 for(const m of list){const item=stock.find(x=>materialKey(x.name,x.unit)===m.key)!;next=adjustStock(next,item.id,-m.quantity,'Estimated recipe issued to production',o.id)}
 return next
}
export function changeOrder(d:Data,id:string,fn:(o:Order)=>Order):Data{
 const old=d.orders.find(x=>x.id===id);if(!old)throw Error('Order no longer exists.')
 let next=fn(old)
 if(next.production&&(next.due!==old.due||next.hours!==old.hours)){next={...next,production:undefined,passport:{...passport(next),events:[...passport(next).events,{at:new Date().toISOString(),label:'Production plan cleared after approved handover or estimate changed'}]}}}
 if(next.production&&next.status!=='Cancelled'){validatePlan(next,next.production);checkTaskConflicts(d.orders,next)}
 let result={...d,orders:d.orders.map(o=>o.id===id?next:o)}
 checkCapacity(d,result)
 if(old.status==='Confirmed'&&next.status==='In production'){
  result=consumeMaterials(result,next)
  if(activeQuote(next)?.cost){next={...next,stockIssuedAt:new Date().toISOString()};result={...result,orders:result.orders.map(o=>o.id===id?next:o)}}
 }
 return result
}
export function saveProduction(d:Data,id:string,plan:ProductionPlan|null):Data{
 return changeOrder(d,id,o=>{if(!['Inquiry','Quoted','Pending advance','Confirmed'].includes(o.status))throw Error('Production tasks are locked after production begins.');if(plan)validatePlan(o,plan);const p=passport(o);return {...o,production:plan?{tasks:plan.tasks.map(t=>({...t}))}:undefined,passport:{...p,events:[...p.events,{at:new Date().toISOString(),label:plan?'Production schedule saved':'Production schedule cleared'}]}}})
}
