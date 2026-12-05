import { describe, expect, it } from 'vitest';
import { diasAte, formatarData, hojeIso } from './datas';

describe('datas', () => {
  const agora = new Date(2026, 11, 5, 23, 30); // 05/12/2026 23:30 local
  it('conta dias corridos sem erro de fuso', () => {
    expect(diasAte('2026-12-05', agora)).toBe(0);
    expect(diasAte('2026-12-12', agora)).toBe(7);
    expect(diasAte('2027-01-01', agora)).toBe(27);
    expect(diasAte('2026-12-04', agora)).toBe(-1);
  });
  it('formata em padrão brasileiro', () => {
    expect(formatarData('2026-03-09')).toBe('09/03/2026');
    expect(hojeIso(agora)).toBe('2026-12-05');
  });
});
