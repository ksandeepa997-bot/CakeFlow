export const units=['g','kg','ml','L','each'] as const
export type Unit=typeof units[number]
export type IngredientLine={id:string;name:string;packQty:number;packUnit:Unit;packPrice:number;usedQty:number;usedUnit:Unit}
export type CostDraft={lines:IngredientLine[];wastePercent:number;labourHours:number;labourRate:number;decoration:number;packaging:number;utilities:number;delivery:number;other:number;pricingMode:'margin'|'markup';targetPercent:number;manualPrice:number|null}
export type CostBreakdown={ingredients:number;waste:number;labour:number;decoration:number;packaging:number;utilities:number;delivery:number;other:number;total:number;lineCosts:number[]}
export type CostSnapshot={draft:CostDraft;breakdown:CostBreakdown;capturedAt:string;lossAccepted:boolean}
const unitSpec:Record<Unit,{family:string;factor:number}>={g:{family:'weight',factor:1},kg:{family:'weight',factor:1000},ml:{family:'volume',factor:1},L:{family:'volume',factor:1000},each:{family:'count',factor:1}}
const maxMoney=10000000
function scaled(value:number,precision:number,limit:number,field:string):number{
 if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>limit)throw Error(field+' is outside the allowed range.')
 const factor=10**precision,n=Math.round(value*factor)
 if(Math.abs(value-n/factor)>1e-9)throw Error(field+' supports up to '+precision+' decimal places.')
 return n
}
const cents=(v:number,field='Amount')=>scaled(v,2,maxMoney,field)
const quantity=(v:number,field:string)=>scaled(v,3,1000000,field)
const percent=(v:number,max:number,field:string)=>scaled(v,2,max,field)
const rounded=(numerator:bigint,denominator:bigint)=>Number((numerator+denominator/2n)/denominator)
const ceilDiv=(numerator:bigint,denominator:bigint)=>Number((numerator+denominator-1n)/denominator)
export const fixedKeys=['decoration','packaging','utilities','delivery','other'] as const
export const fixedLabels:Record<typeof fixedKeys[number],string>={decoration:'Decorations / toppers',packaging:'Packaging',utilities:'Utilities',delivery:'Delivery',other:'Other overhead'}
export function lineCost(line:IngredientLine):number{
 if(!line.name.trim())throw Error('Every ingredient needs a name.')
 const a=unitSpec[line.packUnit],b=unitSpec[line.usedUnit]
 if(!a||!b||a.family!==b.family)throw Error(line.name+': pack and usage units must have the same dimension.')
 const pack=quantity(line.packQty,'Pack quantity'),used=quantity(line.usedQty,'Used quantity')
 if(!pack||!used)throw Error(line.name+': pack and usage quantities must be greater than zero.')
 if(a.family==='count'&&(!Number.isInteger(line.packQty)||!Number.isInteger(line.usedQty)))throw Error(line.name+': each quantities must be whole numbers.')
 const result=rounded(BigInt(cents(line.packPrice,'Pack price'))*BigInt(used)*BigInt(b.factor),BigInt(pack)*BigInt(a.factor))
 if(result>maxMoney*100)throw Error(line.name+': calculated cost exceeds the demo limit.')
 return result/100
}
export function calculateCost(d:CostDraft):CostBreakdown{
 if(!Array.isArray(d.lines)||d.lines.length>60)throw Error('Use up to 60 ingredient rows.')
 const lineCosts=d.lines.map(lineCost)
 const ingredients=lineCosts.reduce((sum,v)=>sum+cents(v),0)
 const waste=rounded(BigInt(ingredients)*BigInt(percent(d.wastePercent,100,'Ingredient wastage')),10000n)
 const labour=rounded(BigInt(quantity(d.labourHours,'Labour hours'))*BigInt(cents(d.labourRate,'Hourly rate')),1000n)
 const fixed=Object.fromEntries(fixedKeys.map(k=>[k,cents(d[k],fixedLabels[k])])) as Record<typeof fixedKeys[number],number>
 const total=ingredients+waste+labour+fixed.decoration+fixed.packaging+fixed.utilities+fixed.delivery+fixed.other
 if(total>maxMoney*100)throw Error('Total cost exceeds the demo limit.')
 return {ingredients:ingredients/100,waste:waste/100,labour:labour/100,decoration:fixed.decoration/100,packaging:fixed.packaging/100,utilities:fixed.utilities/100,delivery:fixed.delivery/100,other:fixed.other/100,total:total/100,lineCosts}
}
export function suggestedPrice(total:number,mode:CostDraft['pricingMode'],target:number){
 const cost=BigInt(cents(total,'Total cost'))
 if(mode!=='margin'&&mode!=='markup')throw Error('Choose margin or markup.')
 const bp=BigInt(percent(target,mode==='margin'?99.99:1000,'Pricing target'))
 const result=mode==='margin'?ceilDiv(cost*10000n,10000n-bp):ceilDiv(cost*(10000n+bp),10000n)
 if(result>maxMoney*100)throw Error('Suggested price exceeds maximum quote amount. Lower the target.')
 return result/100
}
export function profitAt(total:number,price:number){
 const cost=cents(total,'Total cost'),revenue=cents(price,'Selling price'),profit=revenue-cost
 return {profit:profit/100,margin:revenue===0?null:profit/revenue*100,markup:cost===0?null:profit/cost*100}
}
export function pricedDraft(d:CostDraft){
 const breakdown=calculateCost(d),suggestion=suggestedPrice(breakdown.total,d.pricingMode,d.targetPercent)
 const price=d.manualPrice===null?suggestion:d.manualPrice
 return {breakdown,suggestion,price,...profitAt(breakdown.total,price)}
}
export function lockCost(d:CostDraft,quotedPrice:number,lossAccepted=false):CostSnapshot{
 const {breakdown}=pricedDraft(d),{profit}=profitAt(breakdown.total,quotedPrice)
 if(breakdown.total<=0)throw Error('Record a positive estimated cost before linking a cost snapshot.')
 if(profit<0&&!lossAccepted)throw Error('Confirm the below-cost quotation before issuing.')
 return {draft:{...d,lines:d.lines.map(l=>({...l}))},breakdown:{...breakdown,lineCosts:[...breakdown.lineCosts]},capturedAt:new Date().toISOString(),lossAccepted:profit<0&&lossAccepted}
}
export const blankCost=(hours=0):CostDraft=>({lines:[],wastePercent:0,labourHours:hours,labourRate:0,decoration:0,packaging:0,utilities:0,delivery:0,other:0,pricingMode:'margin',targetPercent:20,manualPrice:null})
export function sampleCost():CostDraft{return {...blankCost(3),lines:[
 {id:'sample-flour',name:'Cake flour',packQty:1,packUnit:'kg',packPrice:400,usedQty:500,usedUnit:'g'},
 {id:'sample-butter',name:'Butter',packQty:250,packUnit:'g',packPrice:700,usedQty:500,usedUnit:'g'},
 {id:'sample-sugar',name:'Sugar',packQty:1,packUnit:'kg',packPrice:300,usedQty:400,usedUnit:'g'},
 {id:'sample-eggs',name:'Eggs',packQty:10,packUnit:'each',packPrice:600,usedQty:8,usedUnit:'each'}],
 labourRate:600,decoration:1250,packaging:500,utilities:350,delivery:650,manualPrice:8500}}
