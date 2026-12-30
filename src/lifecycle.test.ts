import {test} from 'node:test'
import assert from 'node:assert/strict'
import {seed,KEY,TTL,startSession,saveSession,readSession,type Data} from './session.ts'
import {createInquiry,validateBrief,passport,quoteOrder,approveQuote,recordPayment,advanceStage,nextStage,cancelOrder,requiredAdvance,activeQuote} from './orders.ts'
import {sampleCost,calculateCost} from './costing.ts'
import {changeOrder,saveProduction,stockOverview,inventoryOf,loads,adjustStock} from './operations.ts'
import {financialReport,emptyActual,recordActual,emptyHandover,saveHandover,recordDispatch,ledger,recordRefund} from './finance.ts'
const day='2026-12-30',due='2027-01-01T16:00',valid='2027-01-02'
const brief={...passport(seed(Date.parse(day+'T00:00:00Z')).orders[3]).brief,customer:'Portfolio Demo',cake:'Birthday floral cake',due,hours:3,method:'Delivery' as const}
const checklist={...emptyHandover(),recipient:'Demo recipient',checks:{design:true,packaging:true,instructions:true,handover:true}}
function blank():Data{return {...seed(Date.parse(day+'T00:00:00Z')),orders:[]}}
test('complete scenario: create → locked quote → revision → advance top-up → capacity → stock → dispatch → actual profit',()=>{
 let d=createInquiry(blank(),brief,'CF-QA'),id='CF-QA',order=()=>d.orders[0],change=(fn:Parameters<typeof changeOrder>[2])=>{d=changeOrder(d,id,fn)}
 const original=sampleCost()
 assert.equal(calculateCost(original).total,6750)
 change(o=>quoteOrder(o,brief,8500,50,valid,day,original))
 assert.equal(order().status,'Quoted');assert.equal(loads(d).length,0);assert.throws(()=>change(o=>recordPayment(o,4250)))
 change(o=>approveQuote(o,day))
 change(o=>recordPayment(o,4250,{method:'Bank transfer'}))
 assert.equal(order().status,'Confirmed');assert.equal(stockOverview(d).rows.find(x=>x.id==='butter')?.reserved,500)
 const revised={...original,decoration:1650}
 change(o=>quoteOrder(o,{...brief,notes:'New topper'},9000,50,valid,day,revised))
 assert.equal(activeQuote(order())?.amount,8500);assert.equal(activeQuote(order())?.cost?.breakdown.total,6750);assert.equal(nextStage(order()),null)
 change(o=>approveQuote(o,day))
 assert.equal(order().quote,9000);assert.equal(requiredAdvance(order()),4500);assert.equal(nextStage(order()),null);assert.equal(activeQuote(order())?.brief.notes,'New topper');assert.equal(passport(order()).revisions[0].cost?.breakdown.total,6750)
 change(o=>recordPayment(o,250,{method:'Cash'}))
 d=saveProduction(d,id,{tasks:[{id:'b',kind:'Baking',day:'2027-01-01',start:'10:00',hours:1.5},{id:'d',kind:'Decorating',day:'2027-01-01',start:'11:30',hours:1.5}]})
 assert.equal(loads(d)[0].labour,3);assert.equal(loads(d)[0].oven,1.5)
 d=adjustStock(d,'butter',-200,'Sample stock correction')
 assert.equal(stockOverview(d).shopping.find(x=>x.name==='Butter')?.quantity,100)
 assert.throws(()=>change(o=>advanceStage(o,'In production')),/Insufficient Butter/)
 assert.equal(order().status,'Confirmed')
 d=adjustStock(d,'butter',100,'Sample stock receipt')
 change(o=>advanceStage(o,'In production'));assert.equal(inventoryOf(d).find(x=>x.id==='butter')?.quantity,0)
 assert.equal(d.stockMovements?.filter(m=>m.orderId===id).length,4)
 change(o=>advanceStage(o,'Ready'));change(o=>saveHandover(o,checklist))
 assert.throws(()=>change(recordDispatch));change(o=>recordPayment(o,4500,{method:'Bank transfer'}))
 assert.equal(nextStage(order()),null);change(recordDispatch);change(o=>advanceStage(o,'Delivered'))
 assert.equal(financialReport(d).deliveredActualCount,0)
 change(o=>recordActual(o,{...emptyActual(),ingredients:3500,labour:1800,decoration:1300,packaging:400,utilities:200,delivery:400}))
 const r=financialReport(d);assert.equal(r.netCash,9000);assert.equal(r.outstanding,0);assert.equal(r.realizedProfit,1400);assert.equal(r.deliveredEstimatedProfit,1850);assert.equal(r.ledgerReconciled,true);assert.equal(ledger(order()).length,3)
 const db=new Map<string,string>(),storage={getItem:(k:string)=>db.get(k)??null,setItem:(k:string,v:string)=>{db.set(k,v)},removeItem:(k:string)=>{db.delete(k)}},session=startSession(storage,1000)
 assert.ok(saveSession(storage,{...session,data:d},2000));assert.equal(financialReport(readSession(storage,3000)!.data).realizedProfit,1400);assert.equal(readSession(storage,1000+TTL),null);assert.equal(db.has(KEY),false)
})
test('cancel approved costed booking, partial refund and final refund retain audit history and release plan/stock',()=>{
 let d=createInquiry(blank(),brief,'CF-QA'),id='CF-QA';d=changeOrder(d,id,o=>approveQuote(quoteOrder(o,brief,8500,50,valid,day,sampleCost()),day));d=changeOrder(d,id,o=>recordPayment(o,4250))
 d=saveProduction(d,id,{tasks:[{id:'b',kind:'Baking',day:'2027-01-01',start:'10:00',hours:3}]})
 assert.throws(()=>changeOrder(d,id,o=>cancelOrder(o,'Changed plans')))
 d=changeOrder(d,id,o=>cancelOrder(o,'Changed plans',{kind:'Partial refund',amount:1000,method:'Cash'}))
 assert.equal(loads(d).length,0);assert.equal(stockOverview(d).rows.find(x=>x.id==='butter')?.reserved,0)
 d=changeOrder(d,id,o=>recordRefund(o,3250,{method:'Bank transfer',note:'Remaining refund'}))
 const r=financialReport(d);assert.equal(r.netCash,0);assert.equal(r.refunds,4250);assert.equal(r.deliveredRevenue,0);assert.equal(r.ledgerReconciled,true);assert.equal(d.orders[0].passport?.revisions.length,1)
})
test('invalid brief, quote validity, duplicate reference and non-quarter-hour estimate rejected',()=>{
 assert.throws(()=>validateBrief({...brief,due:'2027-02-30T16:00'}))
 assert.throws(()=>validateBrief({...brief,due:'2027-01-01T24:00'}))
 assert.throws(()=>validateBrief({...brief,hours:1.1}))
 assert.throws(()=>validateBrief({...brief,customer:'   '}))
 assert.throws(()=>validateBrief({...brief,reference:'https://example.test/sample.jpg'}))
 const d=createInquiry(blank(),brief,'CF-QA');assert.throws(()=>createInquiry(d,brief,'CF-QA'));assert.throws(()=>quoteOrder(d.orders[0],brief,8500,50,'2027-02-30',day))
})
test('cancelling tentative plan cannot be blocked by another confirmed booking',()=>{
 let d=createInquiry(blank(),brief,'CF-A');d=saveProduction(d,'CF-A',{tasks:[{id:'a',kind:'Baking',day:'2027-01-01',start:'10:00',hours:3}]})
 d=createInquiry(d,brief,'CF-B');d=saveProduction(d,'CF-B',{tasks:[{id:'b',kind:'Baking',day:'2027-01-01',start:'10:00',hours:3}]});d=changeOrder(d,'CF-B',o=>approveQuote(quoteOrder(o,brief,8500,0,valid,day),day))
 d=changeOrder(d,'CF-A',o=>cancelOrder(o,'Cancelled'));assert.equal(d.orders[0].status,'Cancelled');assert.equal(loads(d)[0].labour,3)
})
