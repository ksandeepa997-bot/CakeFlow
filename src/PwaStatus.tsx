import {createContext,useContext,useEffect,useState,type ReactNode} from 'react'
import {useRegisterSW} from 'virtual:pwa-register/react'
import {Download,WifiOff,Smartphone,RefreshCw,CheckCircle2} from 'lucide-react'

type InstallEvent=Event & {prompt:()=>Promise<void>;userChoice:Promise<{outcome:'accepted'|'dismissed'}>}
type PwaState={online:boolean;ready:boolean;installed:boolean;canInstall:boolean;updateAvailable:boolean;install:()=>Promise<void>;applyUpdate:()=>void}
const Context=createContext<PwaState|null>(null)
const isStandalone=()=>window.matchMedia('(display-mode: standalone)').matches||Boolean((navigator as Navigator & {standalone?:boolean}).standalone)
export function PwaProvider({children}:{children:ReactNode}){
 const [online,Online]=useState(navigator.onLine),[installed,Installed]=useState(isStandalone),[prompt,Prompt]=useState<InstallEvent|null>(null)
 const [controlled,Controlled]=useState(Boolean(navigator.serviceWorker?.controller))
 const {offlineReady:[ready],needRefresh:[updateAvailable],updateServiceWorker}=useRegisterSW()
 useEffect(()=>{
  const connection=()=>Online(navigator.onLine),standalone=()=>Installed(isStandalone()),installable=(event:Event)=>{event.preventDefault();Prompt(event as InstallEvent)},done=()=>{Prompt(null);Installed(true)},control=()=>Controlled(Boolean(navigator.serviceWorker?.controller))
  const media=window.matchMedia('(display-mode: standalone)')
  window.addEventListener('online',connection);window.addEventListener('offline',connection);window.addEventListener('beforeinstallprompt',installable);window.addEventListener('appinstalled',done);media.addEventListener('change',standalone);navigator.serviceWorker?.addEventListener('controllerchange',control)
  return()=>{window.removeEventListener('online',connection);window.removeEventListener('offline',connection);window.removeEventListener('beforeinstallprompt',installable);window.removeEventListener('appinstalled',done);media.removeEventListener('change',standalone);navigator.serviceWorker?.removeEventListener('controllerchange',control)}
 },[])
 const install=async()=>{if(!prompt)return;try{await prompt.prompt();const result=await prompt.userChoice;if(result.outcome==='accepted')Installed(true)}catch{/* browser may revoke prompt */}finally{Prompt(null)}}
 return <Context.Provider value={{online,ready:ready||controlled,installed,canInstall:!!prompt,updateAvailable,install,applyUpdate:()=>{void updateServiceWorker(true)}}}>{children}</Context.Provider>
}
export function usePwa(){return useContext(Context)!}
export function PwaStatus(){const p=usePwa();return <>{!p.online&&<div className="offline-notice" role="status"><WifiOff size={16}/> Offline · Demo changes save on this device.</div>}{p.updateAvailable&&<div className="update-notice" role="status"><span>New CakeFlow version ready.</span><a href="#/settings">Update in Settings</a></div>}</>}
export function InstallPanel(){const p=usePwa();return <section className="panel app-install"><div className="panel-head"><div><h2><Smartphone size={21}/> CakeFlow app</h2><p>{p.installed?'Running as an installed app.':'Install on a supported browser for a home-screen shortcut.'}</p></div></div><div className="app-status"><span><CheckCircle2 size={17}/> {p.ready?'Offline app files ready':'Offline app files not yet confirmed'}</span><span>{p.online?'Online':'Offline'}</span></div>{p.canInstall&&!p.installed?<button className="primary" onClick={()=>void p.install()}><Download size={18}/> Install CakeFlow</button>:!p.installed&&<p className="note">Open in your browser: choose Install app or Add to Home Screen from its menu. iPhone: Safari Share → Add to Home Screen. Availability depends on your browser and private Site access.</p>}{p.updateAvailable&&<div className="app-update"><p>New app version available. Save any open form first.</p><button className="secondary" onClick={p.applyUpdate}><RefreshCw size={17}/> Reload to update</button></div>}<p className="note">App files may be cached for offline use. Demo records stay in local storage and expire on the next active check after 24 hours.</p></section>}
