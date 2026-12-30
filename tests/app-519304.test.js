'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { FdlLunarEngine, FdlApp519304 } = require('../assets/app-519304.js');

describe('APP-519304 Vietnamese Astronomical Lunar Engine (UTC+7)', () => {
  it('accurately computes Tết Nguyên Đán 2024, 2025, and 2026 with Can Chi & Zodiac', () => {
    const tet2024 = FdlLunarEngine.getDayInfo(10, 2, 2024);
    assert.deepEqual(
      { d: tet2024.lunar.day, m: tet2024.lunar.month, y: tet2024.lunar.year, leap: tet2024.lunar.leap },
      { d: 1, m: 1, y: 2024, leap: false }
    );
    assert.equal(tet2024.canChi.year, 'Giáp Thìn');
    assert.equal(tet2024.zodiac.chi, 'Thìn');

    const tet2025 = FdlLunarEngine.getDayInfo(29, 1, 2025);
    assert.deepEqual(
      { d: tet2025.lunar.day, m: tet2025.lunar.month, y: tet2025.lunar.year, leap: tet2025.lunar.leap },
      { d: 1, m: 1, y: 2025, leap: false }
    );
    assert.equal(tet2025.canChi.year, 'Ất Tỵ');
    assert.equal(tet2025.zodiac.chi, 'Tỵ');
    assert.equal(tet2025.lunarHoliday, 'Mùng 1 Tết Nguyên Đán');

    const tet2026 = FdlLunarEngine.getDayInfo(17, 2, 2026);
    assert.deepEqual(
      { d: tet2026.lunar.day, m: tet2026.lunar.month, y: tet2026.lunar.year, leap: tet2026.lunar.leap },
      { d: 1, m: 1, y: 2026, leap: false }
    );
    assert.equal(tet2026.canChi.year, 'Bính Ngọ');
    assert.equal(tet2026.zodiac.chi, 'Ngọ');
  });

  it('handles Vietnamese leap months accurately (2025 leap 6, 2023 leap 2, 2020 leap 4)', () => {
    const reg6_2025 = FdlLunarEngine.solarToLunar(25, 6, 2025, 7);
    assert.deepEqual({ d: reg6_2025.day, m: reg6_2025.month, y: reg6_2025.year, leap: reg6_2025.leap }, { d: 1, m: 6, y: 2025, leap: false });

    const leap6_2025 = FdlLunarEngine.solarToLunar(25, 7, 2025, 7);
    assert.deepEqual({ d: leap6_2025.day, m: leap6_2025.month, y: leap6_2025.year, leap: leap6_2025.leap }, { d: 1, m: 6, y: 2025, leap: true });

    const backToSolar2025 = FdlLunarEngine.lunarToSolar(1, 6, 2025, true, 7);
    assert.deepEqual({ d: backToSolar2025.day, m: backToSolar2025.month, y: backToSolar2025.year }, { d: 25, m: 7, y: 2025 });

    const invalidLeap = FdlLunarEngine.lunarToSolar(1, 5, 2025, true, 7);
    assert.equal(invalidLeap, null);

    const leap2_2023 = FdlLunarEngine.solarToLunar(22, 3, 2023, 7);
    assert.deepEqual({ d: leap2_2023.day, m: leap2_2023.month, y: leap2_2023.year, leap: leap2_2023.leap }, { d: 1, m: 2, y: 2023, leap: true });

    const leap4_2020 = FdlLunarEngine.solarToLunar(23, 5, 2020, 7);
    assert.deepEqual({ d: leap4_2020.day, m: leap4_2020.month, y: leap4_2020.year, leap: leap4_2020.leap }, { d: 1, m: 4, y: 2020, leap: true });
  });

  it('roundtrips every single day in 2025 bidirectionally (Solar <-> Lunar)', () => {
    for (let m = 1; m <= 12; m++) {
      const days = FdlLunarEngine.getMonthDays(m, 2025);
      for (const info of days) {
        const back = FdlLunarEngine.lunarToSolar(info.lunar.day, info.lunar.month, info.lunar.year, info.lunar.leap, 7);
        assert.ok(back, `Failed reverse conversion for ${info.solar.iso}`);
        assert.deepEqual(
          { day: back.day, month: back.month, year: back.year },
          { day: info.solar.day, month: info.solar.month, year: info.solar.year },
          `Mismatch on ${info.solar.iso}`
        );
      }
    }
  });

  it('computes 24 Tiết Khí, Giờ Hoàng Đạo, and Ngày Hoàng Đạo/Hắc Đạo', () => {
    const xuanPhan = FdlLunarEngine.getDayInfo(20, 3, 2025);
    assert.equal(xuanPhan.tietKhi.name, 'Xuân Phân');

    const haChi = FdlLunarEngine.getDayInfo(21, 6, 2025);
    assert.equal(haChi.tietKhi.name, 'Hạ Chí');

    const dongChi = FdlLunarEngine.getDayInfo(21, 12, 2025);
    assert.equal(dongChi.tietKhi.name, 'Đông Chí');

    assert.equal(xuanPhan.gioHoangDao.length, 6);
    for (const g of xuanPhan.gioHoangDao) {
      assert.ok(FdlLunarEngine.CHI.includes(g.chi));
      assert.match(g.range, /^\d{2}:\d{2}–\d{2}:\d{2}$/);
    }
    assert.ok(xuanPhan.ngayHoangDao.label === 'Ngày Hoàng Đạo' || xuanPhan.ngayHoangDao.label === 'Ngày Hắc Đạo');
  });

  it('computes 3–7 day upcoming reminders for Rằm, Mùng 1, and Ngày Giỗ', () => {
    // 2025-02-07 is 10/1/2025 Âm lịch -> Rằm tháng Giêng (15/1 = 2025-02-12) is 5 days away!
    const rituals = [
      { id: 'r1', title: 'Rằm tháng Giêng', type: 'ram', lunarDay: 15, lunarMonth: 1, remindBeforeDays: 7, enabled: true },
      { id: 'r2', title: 'Mùng 1 đầu tháng', type: 'mung1', lunarDay: 1, lunarMonth: 1, remindBeforeDays: 7, enabled: true },
      { id: 'r3', title: 'Giỗ Cụ', type: 'gio', lunarDay: 13, lunarMonth: 1, remindBeforeDays: 7, enabled: true },
      { id: 'r4', title: 'Tạm tắt', type: 'gio', lunarDay: 12, lunarMonth: 1, remindBeforeDays: 7, enabled: false }
    ];
    const reminders = FdlLunarEngine.getRitualReminders(rituals, { day: 7, month: 2, year: 2025 }, 7);
    assert.equal(reminders.length, 2);
    assert.equal(reminders[0].ritual.id, 'r3');
    assert.equal(reminders[0].daysUntil, 3);
    assert.equal(reminders[0].isWithin3to7Days, true);

    assert.equal(reminders[1].ritual.id, 'r1');
    assert.equal(reminders[1].daysUntil, 5);
    assert.equal(reminders[1].nextSolarIso, '2025-02-12');
    assert.equal(reminders[1].isWithin3to7Days, true);
  });

  it('supports Gold ICS calendar export, family payload roundtrip, and lock-screen Canvas rendering', () => {
    const defaults = FdlApp519304.getDefaultRituals();
    assert.ok(defaults.length >= 3);

    const token = FdlLunarEngine.encodeFamilyPayload(defaults);
    const decoded = FdlLunarEngine.decodeFamilyPayload(token);
    assert.ok(Array.isArray(decoded));
    assert.equal(decoded.length, defaults.length);
    assert.equal(decoded[0].title, defaults[0].title);

    const ics = FdlLunarEngine.buildIcsCalendar(defaults, { day: 7, month: 2, year: 2025 });
    assert.match(ics, /BEGIN:VCALENDAR/);
    assert.match(ics, /BEGIN:VEVENT/);
    assert.match(ics, /DTSTART;VALUE=DATE:\d{8}/);
    assert.match(ics, /BEGIN:VALARM/);

    const calls = [];
    const mockCtx = {
      createLinearGradient: () => ({ addColorStop: () => {} }),
      fillRect: (...args) => calls.push(['fillRect', args]),
      strokeRect: (...args) => calls.push(['strokeRect', args]),
      fillText: (...args) => calls.push(['fillText', args]),
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => {},
      measureText: (t) => ({ width: String(t).length * 14 }),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      textAlign: '',
      font: ''
    };
    const mockCanvas = { width: 0, height: 0, getContext: () => mockCtx };
    const info = FdlLunarEngine.getDayInfo(29, 1, 2025);
    const reminders = FdlLunarEngine.getRitualReminders(defaults, { day: 29, month: 1, year: 2025 }, 30);
    FdlLunarEngine.renderLockScreenCanvas(mockCanvas, info, reminders);
    assert.equal(mockCanvas.width, 1080);
    assert.equal(mockCanvas.height, 1920);
    assert.ok(calls.some((c) => c[0] === 'fillText' && String(c[1][0]).includes('Ất Tỵ'.toUpperCase())));
  });

  it('regression: never emits lunar day 0 across 1900–2100 (e.g. 2054-05-07, 2062-04-09) and roundtrips', () => {
    for (const [d, m, y] of [[7, 5, 2054], [9, 4, 2062]]) {
      const lunar = FdlLunarEngine.solarToLunar(d, m, y, 7);
      assert.ok(lunar.day >= 1 && lunar.day <= 30, `Expected lunar.day >= 1 on ${y}-${m}-${d}, got ${lunar.day}`);
      const back = FdlLunarEngine.lunarToSolar(lunar.day, lunar.month, lunar.year, lunar.leap, 7);
      assert.deepEqual(
        { day: back?.day, month: back?.month, year: back?.year },
        { day: d, month: m, year: y },
        `Roundtrip failed for ${y}-${m}-${d}`
      );
    }
  });

  it('regression: returns null from lunarToSolar when lunarLeap=true for non-leap years or non-leap months', () => {
    assert.equal(FdlLunarEngine.lunarToSolar(1, 6, 2024, true, 7), null);
    assert.equal(FdlLunarEngine.lunarToSolar(1, 1, 2026, true, 7), null);
    assert.equal(FdlLunarEngine.lunarToSolar(1, 12, 2025, true, 7), null);
  });
});
