import { normalizeSearchText } from '../../../../shared/utils/normalize-search-text';

const CITY_NAMES: Record<string, string> = {
  'ho chi minh': 'TP. Hồ Chí Minh',
  'ho chi minh city': 'TP. Hồ Chí Minh',
  'hcm': 'TP. Hồ Chí Minh',
  'hcmc': 'TP. Hồ Chí Minh',
  'sai gon': 'TP. Hồ Chí Minh',
  'ha noi': 'Hà Nội',
  'da nang': 'Đà Nẵng',
  'hai phong': 'Hải Phòng',
  'can tho': 'Cần Thơ',
  'hue': 'Huế'
};

export function getStoreArea(address: string | undefined): { city: string; district: string } {
  const parts = (address ?? '').split(/[,;]/).map(part => part.trim()).filter(Boolean);
  const localities = parts.filter(part => !/^(viet\s*nam|vietnam|\d{4,6})$/.test(normalizeSearchText(part)));
  const cityPart = localities[localities.length - 1] ?? '';
  const cityPrefix = normalizeSearchText(cityPart).match(/^(?:(?:thanh pho|tinh)\s+|tp(?:\.\s*|\s+))/)?.[0] ?? '';
  const cityName = cityPart.slice(cityPrefix.length).trim();
  const cityKey = normalizeSearchText(cityName).replace(/[^a-z\d\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const districts = cityPart ? localities.slice(0, -1).reverse() : [];
  const districtPart = districts.find(part => /^(quan|huyen|thi xa)\s+.+/.test(normalizeSearchText(part)))
    ?? districts.find(part => /^q\.?\s*\d+$/i.test(part));
  const ward = districts.find(part => /^(phuong|xa|thi tran)\s+.+/.test(normalizeSearchText(part)));
  // Older records may only contain a street. Only infer the city from recognizable address parts.
  const hasLocalities = cityPart !== localities[0] && !!(districtPart || ward) && /^[\p{L}][\p{L}\s]+$/u.test(cityPart);
  const city = CITY_NAMES[cityKey] ?? (cityPrefix || hasLocalities ? cityName : '');
  const district = districtPart?.replace(/^q\.?\s*(\d+)$/i, 'Quận $1') ?? ward ?? '';

  return { city, district: city ? district : '' };
}
