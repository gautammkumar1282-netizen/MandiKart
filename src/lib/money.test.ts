import { describe, expect, it } from 'vitest'
import { fromPaise, lineTotalPaise, lineTotalRupees, sumPaise, toPaise, toQuantityMilli } from './money'

describe('money helpers', () => {
  it('converts rupees to paise without floating point', () => {
    expect(toPaise(40)).toBe(4000)
    expect(toPaise('42.50')).toBe(4250)
    expect(toPaise(0.005)).toBe(1)
  })

  it('prices 500 g of a 40/kg product at 20 rupees', () => {
    expect(lineTotalRupees(40, 0.5)).toBe(20)
    expect(lineTotalPaise(40, 0.5)).toBe(2000)
  })

  it('rounds half a paisa up', () => {
    // 42.555 * 0.25 = 10.63875 -> 10.64
    expect(lineTotalRupees(42.555, 0.25)).toBeCloseTo(10.64, 2)
  })

  it('sums paise exactly', () => {
    expect(sumPaise([2000, 1500, 500])).toBe(4000)
    expect(fromPaise(sumPaise([2000, 1500, 500]))).toBe(40)
  })

  it('converts quantities to milli-units', () => {
    expect(toQuantityMilli(0.25)).toBe(250)
    expect(toQuantityMilli(1.5)).toBe(1500)
  })
})
