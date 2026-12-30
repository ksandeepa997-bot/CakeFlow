import {appendTransaction,validateMoney,handoverAllowed,type PaymentDetails,type CancellationDisposition} from './finance.ts'
import {lockCost,type CostDraft,type CostSnapshot} from './costing.ts'
import type {Data,Order} from './session.ts'
export type Stage='Inquiry'|'Quoted'|'Pending advance'|'Confirmed'|'In production'|'Ready'|'Delivered'|'Cancelled'
export type Brief={customer:string;cake:string;due:string;method:'Pickup'|'Delivery';hours:number;flavour:string;size:string;servings:string;inscription:string;allergies:string;notes:string;reference:string}
export type Revision={number:number;amount:number;advancePercent:number;brief:Brief;createdAt:string;validUntil:string;approvedAt?:string;cost?:CostSnapshot}
export type Passport={brief:Brief;revisions:Revision[];approved?:number;events:{at:string;label:string}[];cancellationReason?:string}
export function passport(o:Order):Passport {
 if(o.passport)return o.passport
 const brief:Brief={customer:o.customer,cake:o.cake,due:o.due,method:o.method,hours:o.hours,flavour:'',size:'',servings:'',inscription:'',allergies:'',notes:'',reference:''}
 const approved=!['Inquiry','Quoted','Pending advance','Cancelled'].includes(o.status)
 return {brief,revisions:approved?[{number:1,amount:o.quote,advancePercent:50,brief:{...brief},createdAt:'',validUntil:'',approvedAt:'Imported demo'}]:[],approved:approved?1:undefined,events:[{at:'',label:'Sample record initialized'}]}
}
export const terminal=(o:Order)=>o.status==='Delivered'||o.status==='Cancelled'
export const editable=(o:Order)=>['Inquiry','Quoted','Pending advance','Confirmed'].includes(o.status)
export const activeQuote=(o:Order)=>passport(o).revisions.find(r=>r.number===passport(o).approved)
export const latestQuote=(o:Order)=>passport(o).revisions.at(-1)
export const pendingQuote=(o:Order)=>{const p=passport(o);return p.revisions.length>0&&p.revisions.at(-1)?.number!==p.approved}
export const requiredAdvance=(o:Order)=>{const r=activeQuote(o);return r?Math.round(r.amount*r.advancePercent)/100:0}
const stamp=()=>new Date().toISOString()
function event(p:Passport,label:string):Passport{return {...p,events:[...p.events,{at:stamp(),label}]}}
function project(o:Order,b:Brief):Order{return {...o,customer:b.customer,cake:b.cake,due:b.due,method:b.method,hours:b.hours}}
const validDay=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s
export function validateBrief(b:Brief):Brief{
 const fields={customer:60,cake:100,flavour:80,size:60,servings:40,inscription:100,allergies:300,notes:600} as const
 for(const [key,max] of Object.entries(fields))if(typeof b[key as keyof typeof fields]!=='string'||b[key as keyof typeof fields].length>max)throw Error('Check the order requirements.')
 const due=/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(b.due)
 if(!b.customer.trim()||!b.cake.trim()||!due||!validDay(due[1])||Number(due[2])>23||Number(due[3])>59||!['Pickup','Delivery'].includes(b.method)||!Number.isFinite(b.hours)||b.hours<.25||b.hours>24||b.hours*4%1!==0)throw Error('Check customer, cake, valid handover date and quarter-hour estimate.')
 if(typeof b.reference!=='string'||(b.reference&&(!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.reference)||b.reference.length>200000)))throw Error('Use a prepared demo reference image.')
 return {...b,customer:b.customer.trim(),cake:b.cake.trim()}
}
export function createInquiry(d:Data,b:Brief,id='CF-'+crypto.randomUUID().slice(0,8).toUpperCase()):Data{
 b=validateBrief(b)
 if(!id||d.orders.some(o=>o.id===id))throw Error('Order reference already exists.')
 const order:Order={...b,id,status:'Inquiry',quote:0,paid:0,passport:{brief:{...b},revisions:[],events:[{at:stamp(),label:'Inquiry created'}]}}
 return {...d,orders:[...d.orders,order]}
}
export function editBrief(o:Order,b:Brief):Order{
 if(!editable(o))throw Error('Brief is locked after production begins.')
 b=validateBrief(b)
 const p=passport(o)
 if(p.revisions.length)throw Error('Create a quote revision to change the brief.')
 return {...project(o,b),passport:event({...p,brief:{...b}},'Order brief updated')}
}
export function quoteOrder(o:Order,b:Brief,amount:number,advancePercent:number,validUntil:string,today:string,costDraft?:CostDraft,lossAccepted=false):Order{
 if(!editable(o))throw Error('Quotation is locked after production begins.')
 b=validateBrief(b)
 if(!Number.isFinite(amount)||amount<.01||Math.abs(amount-Math.round(amount*100)/100)>1e-9||amount>10000000||amount<o.paid||!Number.isInteger(advancePercent)||advancePercent<0||advancePercent>100||!validDay(validUntil)||validUntil<today)throw Error('Check quotation amount, advance rule and expiry date.')
 const cost=costDraft?lockCost(costDraft,Math.round(amount*100)/100,lossAccepted):undefined
 const p=passport(o);const revision:Revision={number:(p.revisions.at(-1)?.number??0)+1,amount:Math.round(amount*100)/100,advancePercent,brief:{...b},createdAt:stamp(),validUntil,...(cost?{cost}:{})}
 return {...o,status:o.status==='Confirmed'?'Confirmed':'Quoted',passport:event({...p,brief:{...b},revisions:[...p.revisions,revision]},'Quotation v'+revision.number+' issued')}
}
export function approveQuote(o:Order,today:string):Order{
 if(!editable(o)||!pendingQuote(o))throw Error('No pending quotation to approve.')
 const p=passport(o),r=p.revisions.at(-1)!
 if(r.validUntil<today)throw Error('This quote expired. Issue a new revision.')
 if(r.amount<o.paid)throw Error('Quote is below the amount already received.')
 const approved={...r,approvedAt:stamp()}
 const newStatus=o.status==='Confirmed'?'Confirmed':o.paid>=Math.round(r.amount*r.advancePercent)/100?'Confirmed':'Pending advance'
 return {...project(o,r.brief),quote:r.amount,status:newStatus,passport:event({...p,brief:{...r.brief},approved:r.number,revisions:p.revisions.map(x=>x.number===r.number?approved:x)},'Quotation v'+r.number+' approved · design snapshot locked')}
}
export function recordPayment(o:Order,value:number,details:PaymentDetails={method:'Cash'}):Order{
 validateMoney(value)
 if(terminal(o)||!activeQuote(o)||pendingQuote(o)||!Number.isFinite(value)||value<.01||Math.round(value*100)/100>Math.round((o.quote-o.paid)*100)/100)throw Error('Payment must be positive, within the approved balance, and not on a pending revision.')
 const recorded=appendTransaction(o,'Receipt',value,details),paid=recorded.paid
 return {...recorded,paid,status:o.status==='Pending advance'&&paid>=requiredAdvance(o)?'Confirmed':o.status,passport:event(passport(o),'Manual demo payment recorded: LKR '+value.toFixed(2))}
}
export function nextStage(o:Order):Stage|null{
 if(pendingQuote(o)||o.paid<requiredAdvance(o))return null
 if(o.status==='Confirmed')return 'In production'
 if(o.status==='In production')return 'Ready'
 if(handoverAllowed(o))return 'Delivered'
 return null
}
export function advanceStage(o:Order,target:Stage):Order{
 if(target!==nextStage(o))throw Error('This order cannot move to that stage.')
 return {...o,status:target,...(target==='Delivered'?{handover:{...o.handover!,completedAt:stamp()}}:{}),passport:event(passport(o),'Moved to '+target)}
}
export function cancelOrder(o:Order,reason:string,disposition?:CancellationDisposition):Order{
 if(terminal(o)||!reason.trim()||reason.length>200)throw Error('Enter a cancellation reason for an active order.')
 let next=o
 if(o.paid>0){
  if(!disposition)throw Error('Choose retain, full refund or partial refund explicitly.')
  if(!['Retain','Full refund','Partial refund'].includes(disposition.kind))throw Error('Choose a valid advance disposition.')
  if(disposition.kind!=='Retain'){
   const amount=disposition.kind==='Full refund'?o.paid:validateMoney(disposition.amount??0)
   if(amount>o.paid||(disposition.kind==='Partial refund'&&amount>=o.paid))throw Error('Partial refund must be less than the received amount.')
   next=appendTransaction(o,'Refund',amount,{method:disposition.method,note:reason})
  }
 }else if(disposition&&disposition.kind!=='Retain')throw Error('There are no collected funds to refund.')
 const p=passport(next)
 return {...next,status:'Cancelled',passport:event({...p,cancellationReason:reason.trim()},'Cancelled: '+reason.trim()+' · retained LKR '+next.paid.toFixed(2))}
}
