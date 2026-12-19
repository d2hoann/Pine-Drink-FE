import { getStoreArea } from './store-area';

describe('store address filters', () => {
  it('groups city abbreviations and recognizes a numbered district', () => {
    expect(getStoreArea('12 Nguyễn Huệ, Q.1, TP.HCM, 70000, Việt Nam')).toEqual({
      city: 'TP. Hồ Chí Minh',
      district: 'Quận 1'
    });
  });

  it('uses the ward when the address has no district', () => {
    expect(getStoreArea('8 Lý Tự Trọng, Phường Bến Thành, Thành phố Hồ Chí Minh')).toEqual({
      city: 'TP. Hồ Chí Minh',
      district: 'Phường Bến Thành'
    });
  });

  it('recognizes province labels and leaves incomplete addresses available in all areas', () => {
    expect(getStoreArea('25 Quốc lộ 20, Huyện Đức Trọng, Tỉnh Lâm Đồng')).toEqual({
      city: 'Lâm Đồng',
      district: 'Huyện Đức Trọng'
    });
    expect(getStoreArea('12 Nguyễn Huệ')).toEqual({ city: '', district: '' });
  });
});
