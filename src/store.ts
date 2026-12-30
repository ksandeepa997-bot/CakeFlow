import {create} from 'zustand'
import {type Session,type Data,KEY,readSession,startSession,saveSession,seed} from './session'
type Store={session:Session|null;error:string;login:()=>void;logout:()=>void;check:()=>void;reset:()=>boolean;update:(fn:(d:Data)=>Data)=>boolean}
const read=()=>{try{return readSession(localStorage)}catch{return null}}
export const useDemo=create<Store>((set,get)=>({
 session:read(),error:'',
 login:()=>{try{set({session:startSession(localStorage),error:''})}catch{set({error:'Local storage is unavailable. Please enable browser storage.'})}},
 logout:()=>{const s=read();if(s){const next={...s,loggedIn:false};try{set({session:saveSession(localStorage,next)?next:null,error:''})}catch{set({error:'Could not save the logout state.'})}}},
 check:()=>{try{const previous=get().session,next=readSession(localStorage);if(JSON.stringify(previous)!==JSON.stringify(next))set({session:next,error:previous&& !next?'Your 24-hour demo session expired. Sample changes were cleared.':''})}catch{set({session:null,error:'Local storage is unavailable.'})}},
 reset:()=>get().update(()=>seed()),
 update:(fn)=>{try{const s=readSession(localStorage);if(!s?.loggedIn){set({session:s,error:'Demo session expired. Sign in again.'});return false;}const next={...s,data:fn(s.data)};const ok=saveSession(localStorage,next);set({session:ok?next:null,error:ok?'':'Demo session expired.'});return ok}catch(e){set({error:e instanceof Error&&!(e instanceof DOMException)?e.message:'Changes could not be saved locally. Check available storage.'});return false}}
}))
window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null)useDemo.getState().check()})
