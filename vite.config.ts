import {defineConfig} from 'vite'
import tailwindcss from '@tailwindcss/vite'
import {VitePWA} from 'vite-plugin-pwa'
export default defineConfig({build:{rollupOptions:{output:{manualChunks(id){if(id.includes('/node_modules/'))return 'vendor'}}}},plugins:[tailwindcss(),VitePWA({registerType:'prompt',injectRegister:false,manifest:{name:'CakeFlow — Baker’s workspace',short_name:'CakeFlow',display:'standalone',scope:'/',id:'/',orientation:'any',theme_color:'#702c43',background_color:'#f8f5ef',start_url:'/',icons:[{src:'/icon-192.png',sizes:'192x192',type:'image/png'},{src:'/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'}]},workbox:{globPatterns:['**/*.{js,css,html,png,svg,woff2}']}})]})
