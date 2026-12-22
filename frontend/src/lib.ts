export type Category = {id:number; name:string; parent_id?:number|null}
export type Expense = {id:number; description:string; amount:string; date:string; category_id:number}
export type Budget = {id:number; month:string; amount:string; category_id:number}
export type Period = 'daily'|'weekly'|'monthly'|'yearly'
export type Report = {start:string; end_exclusive:string; total:string; categories:{id:number; name:string; amount:string}[]; daily:{date:string; amount:string}[]}
export type Currency = 'AUD'|'IDR'|'USD'
export const currencies:Currency[] = ['AUD','IDR','USD']
export const money = (value:number|string) => new Intl.NumberFormat('en-US',{style:'currency',currency:(typeof localStorage !== 'undefined' ? localStorage.getItem('ledger_currency') as Currency : 'USD')||'USD'}).format(Number(value))
export function localDate(d = new Date()) { return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-') }
export function monthStart(d:string) { return d.slice(0,7)+'-01' }
export async function api<T>(path:string, options?:RequestInit):Promise<T> {
  const token = localStorage.getItem('ledger_token')
  const r = await fetch('/api'+path,{...options,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`} : {}),...options?.headers}})
  if (!r.ok) { const data = await r.json().catch(()=>null); throw new Error(typeof data?.detail === 'string' ? data.detail : 'Request failed. Please try again.') }
  return r.status === 204 ? undefined as T : r.json()
}
export const send = (method:string, data:unknown):RequestInit => ({method,body:JSON.stringify(data)})
