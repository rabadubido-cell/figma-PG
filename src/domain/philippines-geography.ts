import geography from './philippines-geography.json'

type Barangay = { code: string; name: string; cityCode: string }

export const philippineRegions = geography.regions
export const philippineProvinces = geography.provinces
export const philippineCities = geography.cities

export function getPhilippineProvincesByRegion(regionCode: string) {
  return philippineProvinces.filter((province) => province.regionCode === regionCode)
}

export function getPhilippineCitiesByProvince(provinceCode: string) {
  return philippineCities.filter((city) => city.provinceCode === provinceCode)
}

let barangayCache: Barangay[] | null = null

export async function getPhilippineBarangaysByCity(cityCode: string): Promise<Barangay[]> {
  if (!barangayCache) {
    const mod = await import('./philippine-barangays.json')
    barangayCache = (mod.default ?? mod) as Barangay[]
  }
  return barangayCache.filter((barangay) => barangay.cityCode === cityCode)
}
