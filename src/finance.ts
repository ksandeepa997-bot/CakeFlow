import type {Order,Data} from './session.ts'
import {activeQuote,passport,terminal,pendingQuote} from './orders.ts'
export type PaymentMethod='Cash'|'Bank transfer'
export type PaymentEntry={id:string;kind:'Receipt'|'Refund';amount:number;method:PaymentMethod|'Unspecified (legacy)';at:string|null;note:string}
export type PaymentDetails={method:PaymentMethod;note?:string}
export type CancellationDisposition={kind:'Retain'|'Full refund'|'Partial refund';amount?:number;method:PaymentMethod}
export const actualKeys=['ingredients','labour','decoration','packaging','utilities','delivery','other'] as const
export type ActualKey=typeof actualKeys[number]
export const actualLabels:Record<ActualKey,string>={ingredients:'Ingredients incl. wastage',labour:'Labour',decoration:'Decoration / toppers',packaging:'Packaging',utilities:'Utilities',delivery:'Delivery',other:'Other overhead'}
export type ActualCosts={amounts:Record<ActualKey,number>;total:number;recordedAt:string}
export const checkKeys=['design','packaging','instructions','handover'] as const
export type CheckKey=typeof checkKeys[number]
export const checkLabels:Record<CheckKey,string>={design:'Cake matches approved design',packaging:'Packaging and condition checked',instructions:'Dietary / non-edible decoration notes reviewed',handover:'Handover details verified'}
export type Handover={checks:Record<CheckKey,boolean>;recipient:string;note:string;photo?:string;dispatchedAt?:string;completedAt?:string}
export const emptyHandover=():Handover=>({checks:{design:false,packaging:false,instructions:false,handover:false},recipient:'',note:''})
export const emptyActual=()=>Object.fromEntries(actualKeys.map(k=>[k,0])) as Record<ActualKey,number>
const cents=(n:number)=>Math.round(n*100)
export const sumMoney=(xs:number[])=>xs.reduce((a,b)=>a+cents(b),0)/100
export function validateMoney(n:number,allowZero=false){
 if(!Number.isFinite(n)||n<(allowZero?0:.01)||n>10000000||Math.abs(n-cents(n)/100)>1e-9)throw Error('Enter a valid LKR amount with up to two decimal places.')
 return cents(n)/100
}
export function ledger(o:Order):PaymentEntry[]{
 if(o.paymentEntries)return o.paymentEntries
 // Earlier demo versions stored aggregate paid only. Preserve exact amount, without inventing method/date.
 return o.paid>0?[{id:'legacy-'+o.id,kind:'Receipt',amount:o.paid,method:'Unspecified (legacy)',at:null,note:'Opening balance from earlier demo'}]:[]
}
export const receipts=(o:Order)=>sumMoney(ledger(o).filter(x=>x.kind==='Receipt').map(x=>x.amount))
export const refunds=(o:Order)=>sumMoney(ledger(o).filter(x=>x.kind==='Refund').map(x=>x.amount))
export const netReceipts=(o:Order)=>sumMoney([receipts(o),-refunds(o)])
export const outstanding=(o:Order)=>!terminal(o)&&activeQuote(o)?Math.max(0,sumMoney([o.quote,-o.paid])):0
export const canReceive=(o:Order)=>!terminal(o)&&!!activeQuote(o)&&!pendingQuote(o)&&outstanding(o)>0
export function appendTransaction(o:Order,kind:PaymentEntry['kind'],amount:number,details:PaymentDetails):Order{
 validateMoney(amount);if(!['Cash','Bank transfer'].includes(details.method))throw Error('Select a manual recording method.')
 const note=(details.note??'').trim();if(note.length>200)throw Error('Payment note is too long.')
 if(kind==='Refund'&&(!note||amount>netReceipts(o)))throw Error('Refund requires a reason and cannot exceed retained funds.')
 const entries=[...ledger(o),{id:crypto.randomUUID(),kind,amount,method:details.method,at:new Date().toISOString(),note}]
 return {...o,paymentEntries:entries,paid:sumMoney(entries.map(e=>e.kind==='Receipt'?e.amount:-e.amount))}
}
export function appendOrderEvent(o:Order,label:string):Order{const p=passport(o);return {...o,passport:{...p,events:[...p.events,{at:new Date().toISOString(),label}]}}}
export function recordRefund(o:Order,amount:number,details:PaymentDetails):Order{
 if(o.status!=='Cancelled')throw Error('Refunds can only be recorded on cancelled orders in this demo.')
 return appendOrderEvent(appendTransaction(o,'Refund',amount,details),'Manual demo refund recorded: LKR '+amount.toFixed(2))
}
export function recordActual(o:Order,amounts:Record<ActualKey,number>):Order{
 if(!['In production','Ready','Delivered','Cancelled'].includes(o.status))throw Error('Record actual costs only after production begins or cancellation.')
 const clean=Object.fromEntries(actualKeys.map(k=>[k,validateMoney(amounts[k],true)])) as Record<ActualKey,number>
 return appendOrderEvent({...o,actualCosts:{amounts:clean,total:sumMoney(Object.values(clean)),recordedAt:new Date().toISOString()}},'Actual order costs recorded')
}
export const checklistComplete=(h?:Handover)=>!!h&&checkKeys.every(k=>h.checks[k]===true)&&!!h.recipient.trim()
export function saveHandover(o:Order,h:Handover):Order{
 if(o.status!=='Ready')throw Error('Handover details can only be edited on ready orders.')
 if(h.recipient.length>80||h.note.length>300||h.photo&&(!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(h.photo)||h.photo.length>200000))throw Error('Check handover details or photo size.')
 if(o.handover?.dispatchedAt&&!checklistComplete(h))throw Error('Dispatched orders must keep a complete handover checklist.')
 return appendOrderEvent({...o,handover:{checks:Object.fromEntries(checkKeys.map(k=>[k,h.checks[k]===true])) as Handover['checks'],recipient:h.recipient.trim(),note:h.note.trim(),photo:h.photo,dispatchedAt:o.handover?.dispatchedAt}},'Handover checklist updated')
}
export function recordDispatch(o:Order):Order{
 if(o.status!=='Ready'||o.method!=='Delivery'||o.handover?.dispatchedAt||!checklistComplete(o.handover)||outstanding(o)>0)throw Error('Complete checklist and payment before dispatch.')
 return appendOrderEvent({...o,handover:{...o.handover!,dispatchedAt:new Date().toISOString()}},'Demo delivery dispatched')
}
export function handoverAllowed(o:Order){return o.status==='Ready'&&o.paid>=o.quote&&checklistComplete(o.handover)&&(o.method==='Pickup'||!!o.handover?.dispatchedAt)}
export function financialReport(d:Data){
 const orders=d.orders,delivered=orders.filter(o=>o.status==='Delivered'),cancelled=orders.filter(o=>o.status==='Cancelled'),pipeline=orders.filter(o=>!terminal(o)&&!!activeQuote(o))
 const costedPipeline=pipeline.filter(o=>!!activeQuote(o)?.cost),costedDelivered=delivered.filter(o=>!!activeQuote(o)?.cost),knownDelivered=delivered.filter(o=>!!o.actualCosts),knownCancelled=cancelled.filter(o=>!!o.actualCosts)
 const actualRevenue=sumMoney(knownDelivered.map(o=>o.quote)),actualCost=sumMoney(knownDelivered.map(o=>o.actualCosts!.total))
 return {
  grossReceipts:sumMoney(orders.map(receipts)),refunds:sumMoney(orders.map(refunds)),netCash:sumMoney(orders.map(netReceipts)),outstanding:sumMoney(orders.map(outstanding)),
  pipelineRevenue:sumMoney(pipeline.map(o=>o.quote)),pipelineEstimatedCost:sumMoney(costedPipeline.map(o=>activeQuote(o)!.cost!.breakdown.total)),pipelineEstimatedProfit:sumMoney(costedPipeline.map(o=>o.quote-activeQuote(o)!.cost!.breakdown.total)),pipelineCount:pipeline.length,pipelineCosted:costedPipeline.length,
  deliveredRevenue:sumMoney(delivered.map(o=>o.quote)),deliveredCount:delivered.length,deliveredEstimatedProfit:sumMoney(costedDelivered.map(o=>o.quote-activeQuote(o)!.cost!.breakdown.total)),deliveredEstimatedCount:costedDelivered.length,
  deliveredActualCount:knownDelivered.length,actualRevenue,actualCost,realizedProfit:sumMoney([actualRevenue,-actualCost]),retained:sumMoney(cancelled.map(netReceipts)),cancelledCount:cancelled.length,cancelledCostCount:knownCancelled.length,cancelledActualCosts:sumMoney(knownCancelled.map(o=>o.actualCosts!.total)),cancelledKnownNet:sumMoney(knownCancelled.map(o=>netReceipts(o)-o.actualCosts!.total)),
  ledgerReconciled:orders.every(o=>cents(netReceipts(o))===cents(o.paid))
 }
}
