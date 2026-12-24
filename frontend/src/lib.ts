export type Category = {id:number; name:string; parent_id?:number|null}
export type Expense = {id:number; description:string; amount:string; date:string; category_id:number}
export type Income = {id:number; description:string; amount:string; date:string}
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
export async function downloadExpenses(start?:string, end?:string) {
  const params = new URLSearchParams()
  if (start) params.set('start', start)
  if (end) params.set('end', end)
  const token = localStorage.getItem('ledger_token')
  const response = await fetch('/api/exports/expenses.xlsx'+(params.size ? `?${params}` : ''), {headers: token ? {Authorization:`Bearer ${token}`} : {}})
  if (!response.ok) throw new Error('Unable to export expenses.')
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `ledger-expenses-${start || 'all'}-${end || 'all'}.xlsx`
  link.click()
  URL.revokeObjectURL(url)
}
export async function uploadExpenses(file: File) {
  const token = localStorage.getItem('ledger_token')
  const form = new FormData()
  form.append('file', file)
  const response = await fetch('/api/expenses/import', {method:'POST', body:form, headers: token ? {Authorization:`Bearer ${token}`} : {}})
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    const detail = data?.detail
    if (detail?.errors) throw new Error(`${detail.message}\n${detail.errors.join('\n')}`)
    throw new Error(typeof detail === 'string' ? detail : 'Unable to import expenses.')
  }
  return response.json() as Promise<{imported:number; skipped:number}>
}
