import {test} from 'node:test'
import assert from 'node:assert/strict'
import {seed} from './session.ts'
import {saveHandover,recordDispatch,emptyHandover} from './finance.ts'
import {passport,quoteOrder,approveQuote,recordPayment,nextStage,advanceStage,cancelOrder,requiredAdvance,editBrief} from './orders.ts'
const day='2026-12-30', expiry='2027-01-04'
const inquiry=()=>seed(Date.parse(day+'T00:00:00Z')).orders[3]
const quote=()=>{const o=inquiry();return quoteOrder(o,passport(o).brief,8500,50,expiry,day)}
test('quote requires approval before payment',()=>{const o=quote();assert.equal(o.status,'Quoted');assert.throws(()=>recordPayment(o,100));assert.equal(approveQuote(o,day).status,'Pending advance')})
test('required advance gates confirmation and production',()=>{let o=approveQuote(quote(),day);assert.equal(requiredAdvance(o),4250);o=recordPayment(o,4000);assert.equal(o.status,'Pending advance');assert.equal(nextStage(o),null);o=recordPayment(o,250);assert.equal(o.status,'Confirmed');assert.equal(nextStage(o),'In production')})
test('confirmed revision preserves approved snapshot until accepted',()=>{let o=recordPayment(approveQuote(quote(),day),4250);const b={...passport(o).brief,cake:'Revised floral cake'};o=quoteOrder(o,b,10000,50,expiry,day);assert.equal(o.quote,8500);assert.notEqual(o.cake,b.cake);assert.equal(o.status,'Confirmed');assert.equal(nextStage(o),null);o=approveQuote(o,day);assert.equal(o.quote,10000);assert.equal(o.cake,b.cake);assert.equal(passport(o).revisions[0].amount,8500);assert.equal(nextStage(o),null);o=recordPayment(o,750);assert.equal(nextStage(o),'In production')})
test('expiry and invalid numbers rejected',()=>{assert.throws(()=>approveQuote(quote(),'2027-01-05'));const o=inquiry();assert.throws(()=>quoteOrder(o,passport(o).brief,-1,50,expiry,day));assert.throws(()=>quoteOrder(o,passport(o).brief,1,101,expiry,day))})
test('adjacent lifecycle and full settlement',()=>{let o=recordPayment(approveQuote(quote(),day),4250);assert.throws(()=>advanceStage(o,'Ready'));o=advanceStage(o,'In production');assert.throws(()=>editBrief(o,passport(o).brief));o=advanceStage(o,'Ready');assert.equal(nextStage(o),null);assert.throws(()=>recordPayment(o,4251));o=recordPayment(o,4250);assert.equal(nextStage(o),null);o=saveHandover(o,{...emptyHandover(),checks:{design:true,packaging:true,instructions:true,handover:true},recipient:'Demo recipient'});o=recordDispatch(o);o=advanceStage(o,'Delivered');assert.equal(nextStage(o),null)})
test('unpaid cancellation requires reason; paid requires refund workflow',()=>{assert.throws(()=>cancelOrder(inquiry(),''));assert.equal(cancelOrder(inquiry(),'Demo customer cancelled').status,'Cancelled');assert.throws(()=>cancelOrder(recordPayment(approveQuote(quote(),day),100),'Cancelled'))})
