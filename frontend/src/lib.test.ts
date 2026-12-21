import {describe,it,expect} from 'vitest'
import {localDate,monthStart,money} from './lib'
describe('display helpers',()=>{
 it('formats local dates and month boundaries',()=>{
  expect(localDate(new Date(2026,2,4))).toBe('2026-03-04')
  expect(monthStart('2026-03-31')).toBe('2026-03-01')
 })
 it('formats monetary amounts',()=>expect(money('1234.50')).toBe('$1,234.50'))
})
