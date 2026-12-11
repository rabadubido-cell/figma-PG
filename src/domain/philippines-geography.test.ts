import { describe, expect, it } from 'vitest'
import {
  getPhilippineBarangaysByCity,
  getPhilippineCitiesByProvince,
  getPhilippineProvincesByRegion,
  philippineRegions,
} from './philippines-geography'

describe('Philippine address geography', () => {
  it('loads every PSGC region', () => {
    expect(philippineRegions).toHaveLength(17)
  })

  it('lists NCR district provinces from the NCR region', () => {
    const ncr = getPhilippineProvincesByRegion('13')
    expect(ncr.map((province) => province.name)).toContain('Ncr, Second District')
  })

  it('lists cities under the selected province', () => {
    expect(getPhilippineCitiesByProvince('1376').map((city) => city.name)).toContain('City Of Makati')
    expect(getPhilippineCitiesByProvince('1376').map((city) => city.name)).toContain('Pateros')
  })

  it('lists barangays under the selected city', async () => {
    const makati = getPhilippineCitiesByProvince('1376').find((city) => city.name === 'City Of Makati')
    expect(makati).toBeDefined()
    const barangays = await getPhilippineBarangaysByCity(makati!.code)
    expect(barangays.length).toBeGreaterThan(0)
  })
})
