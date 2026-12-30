import type {PaymentEntry,ActualCosts,Handover} from './finance.ts'
import type {ProductionPlan,StockItem,StockMovement} from './operations.ts'
import type {CostDraft} from './costing.ts'
import type {Passport,Stage} from './orders.ts'
export const KEY='cakeflow.demo.v1'
export const TTL=24*60*60*1000
export type Order={id:string; customer:string; cake:string; due:string; status:Stage; quote:number; paid:number; hours:number; method:'Pickup'|'Delivery'; passport?:Passport; production?:ProductionPlan;stockIssuedAt?:string;paymentEntries?:PaymentEntry[];actualCosts?:ActualCosts;handover?:Handover}
export type Data={orders:Order[]; capacity:number; business:string; costings?:Record<string,CostDraft>;ovenCapacity?:number; inventory?:StockItem[];stockMovements?:StockMovement[]}
export type Session={startedAt:number; expiresAt:number; loggedIn:boolean; data:Data}
export type StorageLike=Pick<Storage,'getItem'|'setItem'|'removeItem'>
export function dateKey(d:Date){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit',day:'2-digit'}).format(d)}
export function seed(now=Date.now()):Data {
 const today=dateKey(new Date(now)),tomorrow=dateKey(new Date(now+86400000))
 return {business:'Willow & Whisk Studio',capacity:8,orders:[
 {id:'CF-1042',customer:'Nethmi (Demo)',cake:'Rose garden birthday cake',due:today+'T16:30',status:'In production',quote:8500,paid:4250,hours:3,method:'Pickup'},
 {id:'CF-1043',customer:'Amaya (Demo)',cake:'Chocolate ribbon cake',due:today+'T18:00',status:'Confirmed',quote:6200,paid:3100,hours:2,method:'Delivery'},
 {id:'CF-1044',customer:'Ravi (Demo)',cake:'Pearl anniversary cake',due:today+'T15:00',status:'Ready',quote:9500,paid:6500,hours:1,method:'Pickup'},
 {id:'CF-1045',customer:'Ishara (Demo)',cake:'Lemon floral celebration',due:tomorrow+'T11:00',status:'Inquiry',quote:12000,paid:0,hours:4,method:'Delivery'}]}
}
export function readSession(storage:StorageLike,now=Date.now()):Session|null{
 const raw=storage.getItem(KEY);if(!raw)return null;
 try{const s=JSON.parse(raw) as Session;if(!s||typeof s.loggedIn!=='boolean'||!Number.isFinite(s.startedAt)||s.expiresAt!==s.startedAt+TTL||now>=s.expiresAt||!s.data||!Array.isArray(s.data.orders)){storage.removeItem(KEY);return null}return s}catch{storage.removeItem(KEY);return null}
}
export function startSession(storage:StorageLike,now=Date.now()):Session{
 const current=readSession(storage,now);const s:Session=current?{...current,loggedIn:true}:{startedAt:now,expiresAt:now+TTL,loggedIn:true,data:seed(now)};storage.setItem(KEY,JSON.stringify(s));return s
}
export function saveSession(storage:StorageLike,s:Session,now=Date.now()):boolean{if(now>=s.expiresAt){const current=readSession(storage,now);if(!current||current.startedAt===s.startedAt)storage.removeItem(KEY);return false}storage.setItem(KEY,JSON.stringify(s));return true}
export function money(n:number){return 'Rs. '+n.toLocaleString('en-LK',{maximumFractionDigits:2})}
