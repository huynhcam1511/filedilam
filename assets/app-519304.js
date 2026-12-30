(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    var api = factory();
    root.FdlLunarEngine = api.FdlLunarEngine;
    root.FdlApp519304 = api.FdlApp519304;
  }
}(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  var PI = Math.PI;
  function INT(d) {
    return Math.floor(d);
  }

  var CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
  var CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
  var CON_GIAP_LABELS = [
    'Chuột (Tý)', 'Trâu (Sửu)', 'Hổ (Dần)', 'Mèo (Mão)',
    'Rồng (Thìn)', 'Rắn (Tỵ)', 'Ngựa (Ngọ)', 'Dê (Mùi)',
    'Khỉ (Thân)', 'Gà (Dậu)', 'Chó (Tuất)', 'Lợn (Hợi)'
  ];
  var WEEKDAYS_VI = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  var GIO_RANGES = [
    '23:00–01:00', '01:00–03:00', '03:00–05:00', '05:00–07:00',
    '07:00–09:00', '09:00–11:00', '11:00–13:00', '13:00–15:00',
    '15:00–17:00', '17:00–19:00', '19:00–21:00', '21:00–23:00'
  ];
  var GIO_HOANG_DAO_TABLE = [
    [0, 1, 3, 6, 8, 9],
    [2, 3, 5, 8, 10, 11],
    [0, 1, 4, 5, 7, 10],
    [0, 2, 3, 6, 7, 9],
    [2, 4, 5, 8, 9, 11],
    [1, 4, 6, 7, 10, 11]
  ];
  var HOANG_DAO_STARS = [
    { name: 'Thanh Long', good: true },
    { name: 'Minh Đường', good: true },
    { name: 'Thiên Hình', good: false },
    { name: 'Chu Tước', good: false },
    { name: 'Kim Quỹ', good: true },
    { name: 'Bảo Quang', good: true },
    { name: 'Bạch Hổ', good: false },
    { name: 'Ngọc Đường', good: true },
    { name: 'Thiên Lao', good: false },
    { name: 'Huyền Vũ', good: false },
    { name: 'Tư Mệnh', good: true },
    { name: 'Câu Trần', good: false }
  ];
  var TIET_KHI_NAMES = [
    'Xuân Phân', 'Thanh Minh', 'Cốc Vũ', 'Lập Hạ', 'Tiểu Mãn', 'Mang Chủng',
    'Hạ Chí', 'Tiểu Thử', 'Đại Thử', 'Lập Thu', 'Xử Thử', 'Bạch Lộ',
    'Thu Phân', 'Hàn Lộ', 'Sương Giáng', 'Lập Đông', 'Tiểu Tuyết', 'Đại Tuyết',
    'Đông Chí', 'Tiểu Hàn', 'Đại Hàn', 'Lập Xuân', 'Vũ Thủy', 'Kinh Trập'
  ];
  var PROVERBS_VI = [
    'Uống nước nhớ nguồn, ăn quả nhớ người trồng cây.',
    'Cây có cội, nước có nguồn; con người có tổ có tiên.',
    'Gia hòa vạn sự hưng, tâm an vạn sự thành.',
    'Công cha như núi Thái Sơn, nghĩa mẹ như nước trong nguồn chảy ra.',
    'Một nén hương thơm lòng thành kính, ngàn đời con cháu nhớ ơn sâu.',
    'Thuận vợ thuận chồng tát biển Đông cũng cạn.',
    'Khéo ăn thì no, khéo co thì ấm.',
    'Lời nói chẳng mất tiền mua, lựa lời mà nói cho vừa lòng nhau.',
    'Tích đức phùng đức, hành thiện gặp lành.',
    'Kính trên nhường dưới, trong ấm ngoài êm.',
    'Chim có tổ, người có tông; như cây có cội, như sông có nguồn.',
    'An cư lạc nghiệp, phúc lộc trường tồn.',
    'Chữ tâm kia mới bằng ba chữ tài.',
    'Làm ăn giữ chữ tín, giữ nhà giữ nếp gia phong.',
    'Đói cho sạch, rách cho thơm; sống ngay thẳng lòng thanh thản.'
  ];
  var LUNAR_HOLIDAYS = {
    '1-1': 'Mùng 1 Tết Nguyên Đán',
    '1-2': 'Mùng 2 Tết Nguyên Đán',
    '1-3': 'Mùng 3 Tết Nguyên Đán',
    '1-15': 'Tết Nguyên Tiêu (Rằm tháng Giêng)',
    '3-3': 'Tết Hàn Thực',
    '3-10': 'Giỗ Tổ Hùng Vương',
    '4-15': 'Lễ Phật Đản',
    '5-5': 'Tết Đoan Ngọ',
    '7-15': 'Lễ Vu Lan (Rằm tháng 7)',
    '8-15': 'Tết Trung Thu (Rằm tháng 8)',
    '10-10': 'Tết Cơm Mới',
    '12-23': 'Tiễn Ông Công Ông Táo'
  };
  var SOLAR_HOLIDAYS = {
    '1-1': 'Tết Dương lịch',
    '14-2': 'Lễ Tình nhân (14/2)',
    '8-3': 'Quốc tế Phụ nữ (8/3)',
    '30-4': 'Giải phóng miền Nam (30/4)',
    '1-5': 'Quốc tế Lao động (1/5)',
    '2-9': 'Quốc khánh (2/9)',
    '20-10': 'Ngày Phụ nữ Việt Nam (20/10)',
    '20-11': 'Ngày Nhà giáo Việt Nam (20/11)',
    '25-12': 'Lễ Giáng Sinh'
  };

  function jdFromDate(dd, mm, yy) {
    var a = INT((14 - mm) / 12);
    var y = yy + 4800 - a;
    var m = mm + 12 * a - 3;
    var jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - INT(y / 100) + INT(y / 400) - 32045;
    if (jd < 2299161) {
      jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - 32083;
    }
    return jd;
  }

  function jdToDate(jd) {
    var a, b, c, d, e, m;
    if (jd > 2299160) {
      a = jd + 32044;
      b = INT((4 * a + 3) / 146097);
      c = a - INT((b * 146097) / 4);
    } else {
      b = 0;
      c = jd + 32082;
    }
    d = INT((4 * c + 3) / 1461);
    e = c - INT((1461 * d) / 4);
    m = INT((5 * e + 2) / 153);
    var day = e - INT((153 * m + 2) / 5) + 1;
    var month = m + 3 - 12 * INT(m / 10);
    var year = b * 100 + d - 4800 + INT(m / 10);
    return [day, month, year];
  }

  function NewMoon(k) {
    var T = k / 1236.85;
    var T2 = T * T;
    var T3 = T2 * T;
    var dr = PI / 180;
    var Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
    Jd1 = Jd1 + 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
    var M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
    var Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
    var F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
    var C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
    C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
    C1 = C1 - 0.0004 * Math.sin(dr * 3 * Mpr);
    C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
    C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
    C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
    C1 = C1 + 0.0010 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
    var deltat;
    if (T < -11) {
      deltat = 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3;
    } else {
      deltat = -0.000278 + 0.000265 * T + 0.000262 * T2;
    }
    return Jd1 + C1 - deltat;
  }

  function getNewMoonDay(k, timeZone) {
    return INT(NewMoon(k) + 0.5 + timeZone / 24);
  }

  function SunLongitude(jdn) {
    var T = (jdn - 2451545.0) / 36525;
    var T2 = T * T;
    var dr = PI / 180;
    var M = 357.52910 + 35999.05030 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
    var L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
    var DL = (1.914600 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
    DL = DL + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.000290 * Math.sin(dr * 3 * M);
    var L = L0 + DL;
    L = L * dr;
    L = L - PI * 2 * INT(L / (PI * 2));
    return L;
  }

  function getSunLongitude(dayNumber, timeZone) {
    return INT((SunLongitude(dayNumber - 0.5 - timeZone / 24) / PI) * 6);
  }

  function getSunLongitudeDeg(dayNumber, timeZone) {
    var rad = SunLongitude(dayNumber - 0.5 - timeZone / 24);
    var deg = (rad * 180) / PI;
    return ((deg % 360) + 360) % 360;
  }

  function getLunarMonth11(yy, timeZone) {
    var off = jdFromDate(31, 12, yy) - 2415021;
    var k = INT(off / 29.530588853);
    var nm = getNewMoonDay(k, timeZone);
    var sunLong = getSunLongitude(nm, timeZone);
    if (sunLong >= 9) {
      nm = getNewMoonDay(k - 1, timeZone);
    }
    return nm;
  }

  function getLeapMonthOffset(a11, timeZone) {
    var k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
    var last = 0;
    var i = 1;
    var arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
    do {
      last = arc;
      i++;
      arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
    } while (arc !== last && i < 14);
    return i - 1;
  }

  function solarToLunar(dd, mm, yy, timeZone) {
    var tz = typeof timeZone === 'number' ? timeZone : 7;
    var dayNumber = jdFromDate(dd, mm, yy);
    var nmIdx = INT((dayNumber - 2415021.076998695) / 29.530588853) + 1;
    var monthStart = getNewMoonDay(nmIdx, tz);
    while (monthStart > dayNumber) {
      nmIdx -= 1;
      monthStart = getNewMoonDay(nmIdx, tz);
    }
    while (getNewMoonDay(nmIdx + 1, tz) <= dayNumber) {
      nmIdx += 1;
      monthStart = getNewMoonDay(nmIdx, tz);
    }
    var a11 = getLunarMonth11(yy, tz);
    var b11 = a11;
    var lunarYear;
    if (a11 >= monthStart) {
      lunarYear = yy;
      a11 = getLunarMonth11(yy - 1, tz);
    } else {
      lunarYear = yy + 1;
      b11 = getLunarMonth11(yy + 1, tz);
    }
    var lunarDay = dayNumber - monthStart + 1;
    var diff = INT((monthStart - a11) / 29);
    var lunarLeap = false;
    var lunarMonth = diff + 11;
    if (b11 - a11 > 365) {
      var leapMonthDiff = getLeapMonthOffset(a11, tz);
      if (diff >= leapMonthDiff) {
        lunarMonth = diff + 10;
        if (diff === leapMonthDiff) {
          lunarLeap = true;
        }
      }
    }
    if (lunarMonth > 12) {
      lunarMonth = lunarMonth - 12;
    }
    if (lunarMonth >= 11 && diff < 4) {
      lunarYear -= 1;
    }
    var nextMonthStart = getNewMoonDay(nmIdx + 1, tz);
    var monthLength = nextMonthStart - monthStart;
    return {
      day: lunarDay,
      month: lunarMonth,
      year: lunarYear,
      leap: lunarLeap,
      jd: dayNumber,
      monthLength: monthLength
    };
  }

  function lunarToSolar(lunarDay, lunarMonth, lunarYear, lunarLeap, timeZone) {
    var tz = typeof timeZone === 'number' ? timeZone : 7;
    var isLeap = Boolean(lunarLeap);
    var a11, b11;
    if (lunarMonth < 11) {
      a11 = getLunarMonth11(lunarYear - 1, tz);
      b11 = getLunarMonth11(lunarYear, tz);
    } else {
      a11 = getLunarMonth11(lunarYear, tz);
      b11 = getLunarMonth11(lunarYear + 1, tz);
    }
    var k = INT(0.5 + (a11 - 2415021.076998695) / 29.530588853);
    var off = lunarMonth - 11;
    if (off < 0) off += 12;
    if (b11 - a11 > 365) {
      var leapOff = getLeapMonthOffset(a11, tz);
      var leapMonth = leapOff - 2;
      if (leapMonth <= 0) leapMonth += 12;
      if (isLeap && lunarMonth !== leapMonth) {
        return null;
      }
      if (isLeap || off >= leapOff) {
        off += 1;
      }
    } else if (isLeap) {
      return null;
    }
    var monthStart = getNewMoonDay(k + off, tz);
    var nextMonthStart = getNewMoonDay(k + off + 1, tz);
    var monthLength = nextMonthStart - monthStart;
    var clampedDay = Math.min(Math.max(1, INT(lunarDay)), monthLength);
    var jd = monthStart + clampedDay - 1;
    var solarArr = jdToDate(jd);
    return {
      day: solarArr[0],
      month: solarArr[1],
      year: solarArr[2],
      jd: jd,
      clampedFrom30: INT(lunarDay) === 30 && monthLength === 29
    };
  }

  function getLunarMonthLength(lunarMonth, lunarYear, lunarLeap, timeZone) {
    var res = lunarToSolar(1, lunarMonth, lunarYear, lunarLeap, timeZone);
    if (!res) return 0;
    var lunar = solarToLunar(res.day, res.month, res.year, timeZone);
    return lunar.monthLength || 29;
  }

  function getYearCanChi(lunarYear) {
    var canIdx = ((lunarYear + 6) % 10 + 10) % 10;
    var chiIdx = ((lunarYear + 8) % 12 + 12) % 12;
    return CAN[canIdx] + ' ' + CHI[chiIdx];
  }

  function getMonthCanChi(lunarMonth, lunarYear) {
    var yearCanIdx = ((lunarYear + 6) % 10 + 10) % 10;
    var firstMonthCanIdx = ((yearCanIdx % 5) * 2 + 2) % 10;
    var canIdx = (firstMonthCanIdx + (lunarMonth - 1)) % 10;
    var chiIdx = (lunarMonth + 1) % 12;
    return CAN[canIdx] + ' ' + CHI[chiIdx];
  }

  function getDayCanChi(jd) {
    var canIdx = ((jd + 9) % 10 + 10) % 10;
    var chiIdx = ((jd + 1) % 12 + 12) % 12;
    return {
      text: CAN[canIdx] + ' ' + CHI[chiIdx],
      canIdx: canIdx,
      chiIdx: chiIdx,
      can: CAN[canIdx],
      chi: CHI[chiIdx]
    };
  }

  function getHourCanChi(jd, hourChiIdx) {
    var dayCanIdx = ((jd + 9) % 10 + 10) % 10;
    var startCanIdx = (dayCanIdx % 5) * 2;
    var canIdx = (startCanIdx + hourChiIdx) % 10;
    return CAN[canIdx] + ' ' + CHI[hourChiIdx];
  }

  function getZodiacAnimal(lunarYear) {
    var chiIdx = ((lunarYear + 8) % 12 + 12) % 12;
    return {
      chi: CHI[chiIdx],
      chiIdx: chiIdx,
      label: CON_GIAP_LABELS[chiIdx],
      shortLabel: 'Năm ' + CHI[chiIdx]
    };
  }

  function getTietKhi(jd, timeZone) {
    var tz = typeof timeZone === 'number' ? timeZone : 7;
    var degStart = getSunLongitudeDeg(jd, tz);
    var degEnd = getSunLongitudeDeg(jd + 1, tz);
    var idxStart = INT(degStart / 15) % 24;
    var idxEnd = INT(degEnd / 15) % 24;
    var isExactDay = idxStart !== idxEnd;
    var activeIdx = isExactDay ? idxEnd : idxStart;
    return {
      index: activeIdx,
      name: TIET_KHI_NAMES[activeIdx],
      isTransitionDay: isExactDay,
      sunDeg: Math.round(degStart * 10) / 10
    };
  }

  function getGioHoangDao(jd) {
    var chiIdx = ((jd + 1) % 12 + 12) % 12;
    var indices = GIO_HOANG_DAO_TABLE[chiIdx % 6];
    return indices.map(function (hIdx) {
      return {
        chiIdx: hIdx,
        chi: CHI[hIdx],
        canChi: getHourCanChi(jd, hIdx),
        range: GIO_RANGES[hIdx],
        label: CHI[hIdx] + ' (' + GIO_RANGES[hIdx] + ')'
      };
    });
  }

  function getNgayHoangDao(lunarMonth, jd) {
    var dayChiIdx = ((jd + 1) % 12 + 12) % 12;
    var startChi = ((lunarMonth - 1) % 6) * 2;
    var offset = (dayChiIdx - startChi + 12) % 12;
    var star = HOANG_DAO_STARS[offset];
    return {
      isHoangDao: star.good,
      label: star.good ? 'Ngày Hoàng Đạo' : 'Ngày Hắc Đạo',
      starName: star.name
    };
  }

  function getProverbForDate(dd, mm, yy, lunar) {
    var key = lunar.month + '-' + lunar.day;
    if (key === '1-1' && !lunar.leap) {
      return 'Chúc Mừng Năm Mới — Vạn sự bình an, gia đạo hưng thịnh.';
    }
    if (key === '7-15' && !lunar.leap) {
      return 'Lễ Vu Lan báo hiếu — Công cha nghĩa mẹ khắc ghi trọn đời.';
    }
    var idx = Math.abs(jdFromDate(dd, mm, yy)) % PROVERBS_VI.length;
    return PROVERBS_VI[idx];
  }

  function getVietnamTodayParts(nowInput) {
    var now = nowInput ? new Date(nowInput) : new Date();
    var utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
    var vnDate = new Date(utcMs + 7 * 3600000);
    return {
      day: vnDate.getUTCDate(),
      month: vnDate.getUTCMonth() + 1,
      year: vnDate.getUTCFullYear()
    };
  }

  function formatIsoDate(dd, mm, yy) {
    return String(yy) + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
  }

  function getDayInfo(dd, mm, yy) {
    var d = Number(dd);
    var m = Number(mm);
    var y = Number(yy);
    var jd = jdFromDate(d, m, y);
    var lunar = solarToLunar(d, m, y, 7);
    var dayCanChi = getDayCanChi(jd);
    var yearCanChi = getYearCanChi(lunar.year);
    var monthCanChi = getMonthCanChi(lunar.month, lunar.year);
    var weekdayIdx = (jd + 1) % 7;
    var zodiac = getZodiacAnimal(lunar.year);
    var tietKhi = getTietKhi(jd, 7);
    var gioHoangDao = getGioHoangDao(jd);
    var ngayHoangDao = getNgayHoangDao(lunar.month, jd);
    var lunarKey = lunar.month + '-' + lunar.day;
    var solarKey = d + '-' + m;
    var lunarHoliday = (!lunar.leap && LUNAR_HOLIDAYS[lunarKey]) ? LUNAR_HOLIDAYS[lunarKey] : '';
    var solarHoliday = SOLAR_HOLIDAYS[solarKey] || '';

    return {
      solar: {
        day: d,
        month: m,
        year: y,
        iso: formatIsoDate(d, m, y),
        weekdayIdx: weekdayIdx,
        weekday: WEEKDAYS_VI[weekdayIdx]
      },
      lunar: lunar,
      jd: jd,
      canChi: {
        year: yearCanChi,
        month: monthCanChi,
        day: dayCanChi.text,
        dayCan: dayCanChi.can,
        dayChi: dayCanChi.chi
      },
      zodiac: zodiac,
      tietKhi: tietKhi,
      gioHoangDao: gioHoangDao,
      ngayHoangDao: ngayHoangDao,
      lunarHoliday: lunarHoliday,
      solarHoliday: solarHoliday,
      proverb: getProverbForDate(d, m, y, lunar)
    };
  }

  function getMonthDays(mm, yy) {
    var m = Number(mm);
    var y = Number(yy);
    var firstJd = jdFromDate(1, m, y);
    var nextMonth = m === 12 ? 1 : m + 1;
    var nextYear = m === 12 ? y + 1 : y;
    var daysInMonth = jdFromDate(1, nextMonth, nextYear) - firstJd;
    var out = [];
    for (var d = 1; d <= daysInMonth; d++) {
      out.push(getDayInfo(d, m, y));
    }
    return out;
  }

  function findNextRitualOccurrence(ritual, refJd) {
    if (!ritual) return null;
    var refSolarArr = jdToDate(refJd);
    var refLunar = solarToLunar(refSolarArr[0], refSolarArr[1], refSolarArr[2], 7);
    var type = ritual.type || 'gio';
    var targetDay = Math.max(1, Math.min(30, Number(ritual.lunarDay) || 1));

    if (type === 'ram' || type === 'mung1' || ritual.recurring === 'monthly') {
      var mDay = type === 'ram' ? 15 : (type === 'mung1' ? 1 : targetDay);
      var candidates = [];
      var curY = refLunar.year;
      var curM = refLunar.month;
      for (var step = 0; step < 3; step++) {
        var checkM = curM + step;
        var checkY = curY;
        while (checkM > 12) { checkM -= 12; checkY += 1; }
        var reg = lunarToSolar(mDay, checkM, checkY, false, 7);
        if (reg && reg.jd >= refJd) candidates.push({ solar: reg, leap: false, lunarMonth: checkM, lunarYear: checkY });
        var leap = lunarToSolar(mDay, checkM, checkY, true, 7);
        if (leap && leap.jd >= refJd) candidates.push({ solar: leap, leap: true, lunarMonth: checkM, lunarYear: checkY });
      }
      candidates.sort(function (a, b) { return a.solar.jd - b.solar.jd; });
      if (!candidates.length) return null;
      var best = candidates[0];
      return {
        solar: best.solar,
        lunarDay: Math.min(mDay, getLunarMonthLength(best.lunarMonth, best.lunarYear, best.leap, 7)),
        lunarMonth: best.lunarMonth,
        lunarYear: best.lunarYear,
        leap: best.leap,
        daysUntil: best.solar.jd - refJd
      };
    }

    var targetMonth = Math.max(1, Math.min(12, Number(ritual.lunarMonth) || 1));
    var preferLeap = Boolean(ritual.lunarLeap);
    var annualCandidates = [];
    for (var yOff = 0; yOff <= 2; yOff++) {
      var yr = refLunar.year + yOff;
      var sol = lunarToSolar(targetDay, targetMonth, yr, preferLeap, 7);
      if (!sol && preferLeap) {
        sol = lunarToSolar(targetDay, targetMonth, yr, false, 7);
      }
      if (sol && sol.jd >= refJd) {
        var actualLunar = solarToLunar(sol.day, sol.month, sol.year, 7);
        annualCandidates.push({
          solar: sol,
          lunarDay: actualLunar.day,
          lunarMonth: actualLunar.month,
          lunarYear: actualLunar.year,
          leap: actualLunar.leap,
          daysUntil: sol.jd - refJd
        });
      }
    }
    annualCandidates.sort(function (a, b) { return a.solar.jd - b.solar.jd; });
    return annualCandidates[0] || null;
  }

  function getRitualReminders(rituals, referenceSolar, windowDays) {
    var win = typeof windowDays === 'number' ? windowDays : 7;
    var ref = referenceSolar && referenceSolar.day
      ? referenceSolar
      : getVietnamTodayParts();
    var refJd = jdFromDate(ref.day, ref.month, ref.year);
    var list = Array.isArray(rituals) ? rituals : [];

    var results = [];
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (!r || r.enabled === false) continue;
      var occ = findNextRitualOccurrence(r, refJd);
      if (!occ) continue;
      var leadDays = typeof r.remindBeforeDays === 'number' ? r.remindBeforeDays : win;
      if (occ.daysUntil <= Math.max(win, leadDays)) {
        results.push({
          ritual: r,
          daysUntil: occ.daysUntil,
          isToday: occ.daysUntil === 0,
          isWithin3to7Days: occ.daysUntil >= 3 && occ.daysUntil <= 7,
          isUrgent: occ.daysUntil >= 0 && occ.daysUntil <= 7,
          nextSolar: occ.solar,
          nextSolarIso: formatIsoDate(occ.solar.day, occ.solar.month, occ.solar.year),
          nextLunar: {
            day: occ.lunarDay,
            month: occ.lunarMonth,
            year: occ.lunarYear,
            leap: occ.leap
          }
        });
      }
    }
    results.sort(function (a, b) { return a.daysUntil - b.daysUntil; });
    return results;
  }

  function buildIcsCalendar(rituals, referenceSolar) {
    var ref = referenceSolar && referenceSolar.day ? referenceSolar : getVietnamTodayParts();
    var refJd = jdFromDate(ref.day, ref.month, ref.year);
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//File Di Lam//APP-519304 Lich Cung Kieng//VI',
      'CALSCALE:GREGORIAN',
      'X-WR-CALNAME:Lich Cung Kieng & Ngay Gio (APP-519304)'
    ];
    (rituals || []).forEach(function (r, idx) {
      if (!r || r.enabled === false) return;
      var occ = findNextRitualOccurrence(r, refJd);
      if (!occ) return;
      var dtStr = String(occ.solar.year) +
        String(occ.solar.month).padStart(2, '0') +
        String(occ.solar.day).padStart(2, '0');
      var endSolarArr = jdToDate(occ.solar.jd + 1);
      var dtEndStr = String(endSolarArr[2]) +
        String(endSolarArr[1]).padStart(2, '0') +
        String(endSolarArr[0]).padStart(2, '0');
      var cleanTitle = String(r.title || 'Ngày cúng').replace(/[\r\n,;]/g, ' ');
      var checklistNames = Array.isArray(r.checklist)
        ? r.checklist.map(function (c) { return c.name; }).filter(Boolean).join(' • ')
        : '';
      var desc = 'Âm lịch: ' + occ.lunarDay + '/' + occ.lunarMonth + (occ.leap ? ' (Nhuận)' : '') +
        (checklistNames ? '\\nĐồ cúng: ' + checklistNames : '');
      lines.push('BEGIN:VEVENT');
      lines.push('UID:' + String(r.id || ('ritual-' + idx)) + '@filedilam.vn');
      lines.push('DTSTART;VALUE=DATE:' + dtStr);
      lines.push('DTEND;VALUE=DATE:' + dtEndStr);
      lines.push('SUMMARY:' + cleanTitle);
      lines.push('DESCRIPTION:' + desc.replace(/[\r\n]/g, '\\n'));
      lines.push('BEGIN:VALARM');
      lines.push('TRIGGER:-P' + (Number(r.remindBeforeDays) || 3) + 'D');
      lines.push('ACTION:DISPLAY');
      lines.push('DESCRIPTION:Nhắc chuẩn bị ' + cleanTitle);
      lines.push('END:VALARM');
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  }

  function encodeFamilyPayload(rituals) {
    var compact = (rituals || []).map(function (r) {
      return {
        id: r.id,
        title: r.title,
        type: r.type,
        lunarDay: r.lunarDay,
        lunarMonth: r.lunarMonth,
        lunarLeap: Boolean(r.lunarLeap),
        remindBeforeDays: Number(r.remindBeforeDays) || 5,
        notes: r.notes || '',
        checklist: Array.isArray(r.checklist) ? r.checklist : [],
        expenses: r.expenses || {}
      };
    });
    var json = JSON.stringify({ v: 1, rituals: compact });
    if (typeof TextEncoder !== 'undefined' && typeof btoa === 'function') {
      var bytes = new TextEncoder().encode(json);
      var bin = '';
      for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    return Buffer.from(json, 'utf8').toString('base64url');
  }

  function decodeFamilyPayload(token) {
    try {
      if (!token) return null;
      var json = '';
      if (typeof TextDecoder !== 'undefined' && typeof atob === 'function') {
        var b64 = String(token).replace(/-/g, '+').replace(/_/g, '/');
        while (b64.length % 4) b64 += '=';
        var bin = atob(b64);
        var bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        json = new TextDecoder().decode(bytes);
      } else {
        json = Buffer.from(String(token), 'base64url').toString('utf8');
      }
      var parsed = JSON.parse(json);
      if (parsed && Array.isArray(parsed.rituals)) return parsed.rituals;
      return null;
    } catch (e) {
      return null;
    }
  }

  function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight) {
    var words = String(text || '').split(/\s+/);
    var line = '';
    var curY = y;
    for (var n = 0; n < words.length; n++) {
      var testLine = line ? (line + ' ' + words[n]) : words[n];
      var metrics = ctx.measureText ? ctx.measureText(testLine) : { width: testLine.length * 16 };
      if (metrics.width > maxWidth && n > 0) {
        ctx.fillText(line, x, curY);
        line = words[n];
        curY += lineHeight;
      } else {
        line = testLine;
      }
    }
    if (line) ctx.fillText(line, x, curY);
    return curY;
  }

  function renderLockScreenCanvas(canvasEl, dayInfo, reminders) {
    if (!canvasEl || !canvasEl.getContext) return null;
    var W = 1080;
    var H = 1920;
    canvasEl.width = W;
    canvasEl.height = H;
    var ctx = canvasEl.getContext('2d');
    if (!ctx) return null;

    // Classic Tet Red-Gold Gradient Background
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#7f1d1d');
    grad.addColorStop(0.52, '#991b1b');
    grad.addColorStop(1, '#450a0a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle decorative gold border frame
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 48, W - 96, H - 96);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(64, 64, W - 128, H - 128);

    // Top spacer (below phone lock screen clock area)
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 32px Inter, system-ui, sans-serif';
    ctx.fillText('LỊCH BLOCK TRUYỀN THỐNG • ' + dayInfo.canChi.year.toUpperCase(), W / 2, 430);

    ctx.fillStyle = '#fef3c7';
    ctx.font = '600 28px Inter, system-ui, sans-serif';
    ctx.fillText('THÁNG ' + dayInfo.solar.month + ' NĂM ' + dayInfo.solar.year + ' • ' + dayInfo.zodiac.label.toUpperCase(), W / 2, 488);

    // Central Cream Paper Block Card
    var cardX = 96;
    var cardY = 540;
    var cardW = W - 192;
    var cardH = 890;
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(cardX, cardY, cardW, cardH);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 4;
    ctx.strokeRect(cardX, cardY, cardW, cardH);

    // Red top tear-off header strip inside paper card
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(cardX, cardY, cardW, 92);
    ctx.fillStyle = '#fef08a';
    ctx.font = '700 34px Inter, system-ui, sans-serif';
    ctx.fillText(dayInfo.solar.weekday.toUpperCase(), W / 2, cardY + 58);

    // Big Solar Day Number
    ctx.fillStyle = dayInfo.solar.weekdayIdx === 0 ? '#dc2626' : '#0f172a';
    ctx.font = '800 280px Inter, system-ui, sans-serif';
    ctx.fillText(String(dayInfo.solar.day), W / 2, cardY + 370);

    // Holiday or Hoàng Đạo pill text
    ctx.fillStyle = dayInfo.ngayHoangDao.isHoangDao ? '#047857' : '#92400e';
    ctx.font = '700 30px Inter, system-ui, sans-serif';
    var badgeLine = (dayInfo.lunarHoliday || dayInfo.solarHoliday || dayInfo.ngayHoangDao.label) + ' • Sao ' + dayInfo.ngayHoangDao.starName;
    ctx.fillText(badgeLine, W / 2, cardY + 445);

    // Proverb
    ctx.fillStyle = '#334155';
    ctx.font = 'italic 30px Georgia, serif';
    wrapCanvasText(ctx, '“' + dayInfo.proverb + '”', W / 2, cardY + 515, cardW - 96, 44);

    // Divider
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cardX + 48, cardY + 620);
    ctx.lineTo(cardX + cardW - 48, cardY + 620);
    ctx.stroke();

    // Lunar Section inside card
    ctx.fillStyle = '#b91c1c';
    ctx.font = '800 68px Inter, system-ui, sans-serif';
    ctx.fillText('ÂM LỊCH: ' + dayInfo.lunar.day + '/' + dayInfo.lunar.month + (dayInfo.lunar.leap ? ' (Nhuận)' : ''), W / 2, cardY + 705);

    ctx.fillStyle = '#475569';
    ctx.font = '600 29px Inter, system-ui, sans-serif';
    ctx.fillText('Ngày ' + dayInfo.canChi.day + ' • Tháng ' + dayInfo.canChi.month + ' • Tiết ' + dayInfo.tietKhi.name, W / 2, cardY + 768);

    ctx.fillStyle = '#0f172a';
    ctx.font = '600 26px Inter, system-ui, sans-serif';
    var ghdShort = dayInfo.gioHoangDao.slice(0, 4).map(function (g) { return g.chi; }).join(' • ');
    ctx.fillText('Giờ Hoàng Đạo: ' + ghdShort, W / 2, cardY + 828);

    // Bottom Upcoming Ritual Card
    var remList = Array.isArray(reminders) ? reminders : [];
    ctx.fillStyle = 'rgba(255, 251, 235, 0.12)';
    ctx.fillRect(96, 1480, W - 192, 260);
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(96, 1480, W - 192, 260);

    ctx.fillStyle = '#fde047';
    ctx.font = '700 28px Inter, system-ui, sans-serif';
    ctx.fillText('NHẮC LỊCH CÚNG KIẾNG SẮP TỚI', W / 2, 1540);

    if (remList.length > 0) {
      var topRem = remList[0];
      var whenTxt = topRem.daysUntil === 0 ? 'HÔM NAY' : ('Còn ' + topRem.daysUntil + ' ngày');
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 36px Inter, system-ui, sans-serif';
      ctx.fillText(topRem.ritual.title + ' (' + whenTxt + ')', W / 2, 1610);
      ctx.fillStyle = '#fde68a';
      ctx.font = '500 27px Inter, system-ui, sans-serif';
      ctx.fillText('Dương ' + topRem.nextSolar.day + '/' + topRem.nextSolar.month + '/' + topRem.nextSolar.year + '  |  Âm ' + topRem.nextLunar.day + '/' + topRem.nextLunar.month, W / 2, 1670);
    } else {
      ctx.fillStyle = '#fef3c7';
      ctx.font = '500 29px Inter, system-ui, sans-serif';
      ctx.fillText('Không có ngày giỗ / lễ nào trong 7 ngày tới', W / 2, 1625);
    }

    ctx.fillStyle = 'rgba(254, 243, 199, 0.72)';
    ctx.font = '500 23px Inter, system-ui, sans-serif';
    ctx.fillText('FILE ĐI LÀM • APP-519304 Lịch Cúng Kiếng & Ngày Giỗ', W / 2, 1820);
    return canvasEl;
  }

  var FdlLunarEngine = {
    CAN: CAN,
    CHI: CHI,
    TIET_KHI_NAMES: TIET_KHI_NAMES,
    WEEKDAYS_VI: WEEKDAYS_VI,
    jdFromDate: jdFromDate,
    jdToDate: jdToDate,
    solarToLunar: solarToLunar,
    lunarToSolar: lunarToSolar,
    getLunarMonthLength: getLunarMonthLength,
    getYearCanChi: getYearCanChi,
    getMonthCanChi: getMonthCanChi,
    getDayCanChi: getDayCanChi,
    getHourCanChi: getHourCanChi,
    getZodiacAnimal: getZodiacAnimal,
    getTietKhi: getTietKhi,
    getGioHoangDao: getGioHoangDao,
    getNgayHoangDao: getNgayHoangDao,
    getDayInfo: getDayInfo,
    getMonthDays: getMonthDays,
    getVietnamTodayParts: getVietnamTodayParts,
    findNextRitualOccurrence: findNextRitualOccurrence,
    getRitualReminders: getRitualReminders,
    buildIcsCalendar: buildIcsCalendar,
    encodeFamilyPayload: encodeFamilyPayload,
    decodeFamilyPayload: decodeFamilyPayload,
    renderLockScreenCanvas: renderLockScreenCanvas
  };

  // =========================================================================
  // INTERACTIVE MINI APP UI (APP-519304)
  // =========================================================================
  var STORAGE_KEY_RITUALS = 'fdl_app519304_rituals_v1';
  var STORAGE_KEY_GOLD = 'fdl_app519304_gold_preview_v1';

  function esc(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatVnd(n) {
    var num = Math.round(Number(n) || 0);
    return num.toLocaleString('vi-VN') + 'đ';
  }

  function getDefaultRituals() {
    return [
      {
        id: 'RIT-RAM',
        title: 'Cúng Rằm hàng tháng (Ngày 15 Âm lịch)',
        type: 'ram',
        lunarDay: 15,
        lunarMonth: 1,
        lunarLeap: false,
        remindBeforeDays: 5,
        enabled: true,
        notes: 'Thắp hương gia tiên, mâm chay hoặc mâm mặn tùy gia đình.',
        checklist: [
          { id: 'c1', name: 'Hương, đèn cầy & hoa tươi (cúc / huệ)', done: false, cost: 60000 },
          { id: 'c2', name: 'Mâm ngũ quả tươi', done: false, cost: 120000 },
          { id: 'c3', name: 'Xôi gấc / Chè trôi nước', done: false, cost: 80000 },
          { id: 'c4', name: 'Trầu cau, trà, rượu trắng & nước sạch', done: false, cost: 40000 }
        ],
        expenses: { '2026': 300000, '2025': 280000 }
      },
      {
        id: 'RIT-MUNG1',
        title: 'Cúng Mùng 1 đầu tháng (Ngày 1 Âm lịch)',
        type: 'mung1',
        lunarDay: 1,
        lunarMonth: 1,
        lunarLeap: false,
        remindBeforeDays: 5,
        enabled: true,
        notes: 'Sửa soạn bàn thờ sạch sẽ, cầu bình an may mắn cả tháng.',
        checklist: [
          { id: 'c1', name: 'Hoa tươi & trầu cau', done: false, cost: 50000 },
          { id: 'c2', name: 'Trái cây 5 loại', done: false, cost: 100000 },
          { id: 'c3', name: 'Bánh kẹo, trà & nước lọc', done: false, cost: 50000 }
        ],
        expenses: { '2026': 200000 }
      },
      {
        id: 'RIT-GIO-1',
        title: 'Ngày Giỗ Ông Nội (Mẫu — Bấm Sửa để đổi ngày)',
        type: 'gio',
        lunarDay: 18,
        lunarMonth: 4,
        lunarLeap: false,
        remindBeforeDays: 7,
        enabled: true,
        notes: 'Mời con cháu tề tựu đông đủ từ 9h sáng.',
        checklist: [
          { id: 'c1', name: 'Gà luộc nguyên con ngậm hoa hồng', done: false, cost: 350000 },
          { id: 'c2', name: 'Xôi đậu xanh / Xôi gấc (2 đĩa)', done: false, cost: 120000 },
          { id: 'c3', name: 'Canh măng / Miến & Món xào mâm cỗ', done: false, cost: 650000 },
          { id: 'c4', name: 'Hoa tươi, trái cây, hương, vàng mã', done: false, cost: 180000 }
        ],
        expenses: { '2026': 1300000, '2025': 1200000 }
      }
    ];
  }

  function loadRituals() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY_RITUALS);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch (e) {}
    return getDefaultRituals();
  }

  function saveRituals(list) {
    try {
      localStorage.setItem(STORAGE_KEY_RITUALS, JSON.stringify(list || []));
    } catch (e) {}
  }

  function injectStyles() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('fdlApp519304Styles')) return;
    var style = document.createElement('style');
    style.id = 'fdlApp519304Styles';
    style.textContent = [
      '.app519-shell{max-width:1120px;margin:0 auto;padding:16px 16px 48px;font-family:"Inter",system-ui,-apple-system,sans-serif;color:#0f172a;box-sizing:border-box;}',
      '.app519-shell *{box-sizing:border-box;}',
      '.app519-topbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 16px;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;margin-bottom:14px;}',
      '.app519-back-btn{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 14px;border-radius:10px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;font-size:0.84rem;font-weight:600;text-decoration:none;cursor:pointer;transition:background .15s;}',
      '.app519-back-btn:hover{background:#f1f5f9;}',
      '.app519-title-group{display:flex;align-items:center;gap:10px;min-width:0;flex:1;}',
      '.app519-code-pill{font-family:ui-monospace,monospace;font-size:0.74rem;font-weight:700;padding:3px 8px;border-radius:6px;background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;white-space:nowrap;}',
      '.app519-gold-pill{display:inline-flex;align-items:center;gap:6px;min-height:38px;padding:0 12px;border-radius:999px;border:1px solid #f59e0b;background:#fffbeb;color:#92400e;font-size:0.8rem;font-weight:700;cursor:pointer;}',
      '.app519-tabs{display:flex;gap:8px;overflow-x:auto;padding-bottom:6px;margin-bottom:14px;-webkit-overflow-scrolling:touch;}',
      '.app519-tab{min-height:42px;padding:0 16px;border-radius:10px;border:1px solid #e2e8f0;background:#ffffff;color:#475569;font-size:0.84rem;font-weight:600;cursor:pointer;white-space:nowrap;flex-shrink:0;transition:all .15s;}',
      '.app519-tab.is-active{background:#b91c1c;border-color:#b91c1c;color:#ffffff;}',
      '.app519-alert-strip{background:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:12px 16px;margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;}',
      '.app519-grid-2{display:grid;grid-template-columns:390px minmax(0,1fr);gap:16px;align-items:start;}',
      '@media(max-width:900px){.app519-grid-2{grid-template-columns:1fr;}}',
      '.app519-block-card{background:linear-gradient(165deg,#991b1b 0%,#7f1d1d 100%);border:2px solid #f59e0b;border-radius:18px;padding:14px;color:#fef3c7;box-shadow:0 12px 28px -8px rgba(127,29,29,0.32);}',
      '.app519-block-top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 4px 12px;font-size:0.78rem;font-weight:700;letter-spacing:.03em;color:#fde68a;}',
      '.app519-block-paper{background:#fffbeb;color:#0f172a;border-radius:12px;overflow:hidden;border:1px solid #fcd34d;}',
      '.app519-block-weekday{background:#b91c1c;color:#fef08a;text-align:center;padding:9px 12px;font-size:0.95rem;font-weight:800;letter-spacing:.04em;text-transform:uppercase;display:flex;align-items:center;justify-content:space-between;}',
      '.app519-block-nav-btn{min-width:36px;min-height:36px;border-radius:8px;border:1px solid rgba(254,240,138,0.35);background:rgba(255,255,255,0.12);color:#fef08a;font-size:1rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;}',
      '.app519-block-body{padding:16px 16px 14px;text-align:center;}',
      '.app519-solar-big{font-size:5.4rem;line-height:1;font-weight:900;font-variant-numeric:tabular-nums;letter-spacing:-0.03em;margin:4px 0 8px;}',
      '.app519-solar-big.is-sunday{color:#dc2626;}',
      '.app519-proverb{font-family:Georgia,serif;font-style:italic;font-size:0.86rem;line-height:1.45;color:#334155;margin:8px 0 12px;padding:0 6px;}',
      '.app519-lunar-box{border-top:1px dashed #f59e0b;padding-top:12px;margin-top:8px;text-align:left;display:flex;flex-direction:column;gap:8px;}',
      '.app519-lunar-main{display:flex;align-items:center;justify-content:space-between;gap:8px;background:#fef3c7;border:1px solid #fde68a;border-radius:10px;padding:10px 12px;}',
      '.app519-meta-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:0.78rem;}',
      '.app519-meta-cell{background:#ffffff;border:1px solid #f1f5f9;border-radius:8px;padding:7px 9px;}',
      '.app519-panel{background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:16px;}',
      '.app519-cal-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px;flex-wrap:wrap;}',
      '.app519-cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;}',
      '.app519-cal-dow{text-align:center;font-size:0.72rem;font-weight:700;color:#64748b;padding:6px 0;}',
      '.app519-cal-cell{min-height:56px;border:1px solid #f1f5f9;border-radius:9px;background:#ffffff;padding:5px 4px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;cursor:pointer;position:relative;transition:all .12s;}',
      '.app519-cal-cell:hover{border-color:#fca5a5;background:#fef2f2;}',
      '.app519-cal-cell.is-selected{border:2px solid #b91c1c;background:#fef2f2;}',
      '.app519-cal-cell.is-today{box-shadow:inset 0 0 0 1.5px #059669;}',
      '.app519-cal-cell .s-num{font-size:0.9rem;font-weight:700;color:#0f172a;font-variant-numeric:tabular-nums;}',
      '.app519-cal-cell.is-sun .s-num{color:#dc2626;}',
      '.app519-cal-cell .l-num{font-size:0.69rem;font-weight:600;color:#64748b;font-variant-numeric:tabular-nums;}',
      '.app519-cal-cell.is-ritual .l-num{color:#b91c1c;font-weight:700;}',
      '.app519-ritual-dot{width:6px;height:6px;border-radius:50%;background:#d97706;position:absolute;top:5px;right:5px;}',
      '.app519-input,.app519-select{width:100%;min-height:42px;padding:0 12px;border:1px solid #cbd5e1;border-radius:9px;font-size:16px;font-family:inherit;background:#ffffff;color:#0f172a;}',
      '.app519-btn{min-height:42px;padding:0 16px;border-radius:9px;border:none;font-size:0.86rem;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;font-family:inherit;}',
      '.app519-btn-primary{background:#b91c1c;color:#ffffff;}',
      '.app519-btn-primary:hover{background:#991b1b;}',
      '.app519-btn-emerald{background:#059669;color:#ffffff;}',
      '.app519-btn-emerald:hover{background:#047857;}',
      '.app519-btn-outline{background:#ffffff;color:#0f172a;border:1px solid #cbd5e1;}',
      '.app519-btn-outline:hover{background:#f8fafc;}',
      '.app519-ritual-card{border:1px solid #e2e8f0;border-radius:12px;padding:14px;background:#ffffff;margin-bottom:12px;}',
      '.app519-chk-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 0;border-bottom:1px dashed #f1f5f9;font-size:0.84rem;}',
      '.app519-gold-preview-wrap{display:flex;justify-content:center;background:#0f172a;border-radius:14px;padding:16px;}',
      '.app519-gold-preview-wrap canvas{width:252px;height:448px;border-radius:18px;border:3px solid #334155;box-shadow:0 14px 30px rgba(0,0,0,0.45);}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function mount(containerEl, opts) {
    if (!containerEl) return null;
    opts = opts || {};
    injectStyles();

    var todayParts = getVietnamTodayParts();
    var rituals = loadRituals();

    // Check URL family payload import (?family=...)
    try {
      var sp = new URLSearchParams(window.location.search);
      var famToken = sp.get('family');
      if (famToken) {
        var imported = decodeFamilyPayload(famToken);
        if (imported && imported.length) {
          rituals = imported;
          saveRituals(rituals);
        }
      }
    } catch (e) {}

    var uiState = {
      tab: 'block',
      selectedSolar: { day: todayParts.day, month: todayParts.month, year: todayParts.year },
      viewMonth: todayParts.month,
      viewYear: todayParts.year,
      convertSolar: { day: todayParts.day, month: todayParts.month, year: todayParts.year },
      convertLunar: solarToLunar(todayParts.day, todayParts.month, todayParts.year, 7),
      selectedRitualId: rituals[0] ? rituals[0].id : null,
      editingRitualId: null,
      expenseYear: String(todayParts.year),
      goldUnlocked: (function () {
        try { return localStorage.getItem(STORAGE_KEY_GOLD) === '1'; } catch (e) { return false; }
      })(),
      statusNotice: ''
    };

    function shiftSelectedDay(delta) {
      var jd = jdFromDate(uiState.selectedSolar.day, uiState.selectedSolar.month, uiState.selectedSolar.year) + delta;
      var arr = jdToDate(jd);
      uiState.selectedSolar = { day: arr[0], month: arr[1], year: arr[2] };
      uiState.viewMonth = arr[1];
      uiState.viewYear = arr[2];
      render();
    }

    function getRitualLunarDatesForMonth(mm, yy) {
      var days = getMonthDays(mm, yy);
      var map = {};
      days.forEach(function (info) {
        var matched = rituals.some(function (r) {
          if (!r || r.enabled === false) return false;
          if (r.type === 'ram') return info.lunar.day === 15;
          if (r.type === 'mung1') return info.lunar.day === 1;
          return !info.lunar.leap && info.lunar.day === Number(r.lunarDay) && info.lunar.month === Number(r.lunarMonth);
        });
        if (matched || info.lunar.day === 1 || info.lunar.day === 15 || info.lunarHoliday) {
          map[info.solar.day] = true;
        }
      });
      return map;
    }

    function renderAlertBanner() {
      var reminders = getRitualReminders(rituals, todayParts, 7);
      if (!reminders.length) {
        return '<div class="app519-alert-strip" style="background:#f8fafc;border-color:#e2e8f0;">' +
          '<div style="font-size:0.84rem;color:#475569;"><strong>Nhắc lịch 3–7 ngày tới:</strong> Không có ngày giỗ / Rằm / Mùng 1 nào trong 7 ngày tới.</div>' +
          '<button type="button" class="app519-btn app519-btn-outline" data-app519-tab="rituals" style="min-height:36px;font-size:0.78rem;">+ Thêm ngày Giỗ</button>' +
        '</div>';
      }
      var top = reminders[0];
      var whenTxt = top.daysUntil === 0 ? 'HÔM NAY' : ('Còn ' + top.daysUntil + ' ngày nữa');
      return '<div class="app519-alert-strip">' +
        '<div style="min-width:0;flex:1;">' +
          '<div style="font-size:0.74rem;font-weight:700;color:#b45309;text-transform:uppercase;letter-spacing:.03em;">Nhắc lịch sắp tới (' + reminders.length + ' sự kiện trong 7 ngày)</div>' +
          '<div style="font-size:0.9rem;font-weight:700;color:#0f172a;margin-top:2px;">' + esc(top.ritual.title) + ' — <span style="color:#b91c1c;">' + esc(whenTxt) + '</span></div>' +
          '<div style="font-size:0.78rem;color:#475569;margin-top:2px;">Dương lịch: ' + top.nextSolar.day + '/' + top.nextSolar.month + '/' + top.nextSolar.year + ' &bull; Âm lịch: ' + top.nextLunar.day + '/' + top.nextLunar.month + (top.nextLunar.leap ? ' (Nhuận)' : '') + '</div>' +
        '</div>' +
        '<button type="button" class="app519-btn app519-btn-primary" data-app519-open-ritual="' + esc(top.ritual.id) + '" style="min-height:38px;font-size:0.8rem;">Xem mâm cúng</button>' +
      '</div>';
    }

    function renderBlockTab() {
      var info = getDayInfo(uiState.selectedSolar.day, uiState.selectedSolar.month, uiState.selectedSolar.year);
      var monthDays = getMonthDays(uiState.viewMonth, uiState.viewYear);
      var firstDow = monthDays[0].solar.weekdayIdx;
      var offsetMon = (firstDow + 6) % 7; // Mon=0 .. Sun=6
      var ritualDayMap = getRitualLunarDatesForMonth(uiState.viewMonth, uiState.viewYear);
      var ghdList = info.gioHoangDao.map(function (g) { return g.label; });

      var calCells = [];
      for (var blank = 0; blank < offsetMon; blank++) {
        calCells.push('<div style="min-height:56px;"></div>');
      }
      monthDays.forEach(function (dInfo) {
        var isSel = dInfo.solar.day === uiState.selectedSolar.day && dInfo.solar.month === uiState.selectedSolar.month && dInfo.solar.year === uiState.selectedSolar.year;
        var isToday = dInfo.solar.day === todayParts.day && dInfo.solar.month === todayParts.month && dInfo.solar.year === todayParts.year;
        var isSun = dInfo.solar.weekdayIdx === 0;
        var hasDot = Boolean(ritualDayMap[dInfo.solar.day]);
        var lText = dInfo.lunar.day === 1 ? (dInfo.lunar.day + '/' + dInfo.lunar.month + (dInfo.lunar.leap ? 'N' : '')) : String(dInfo.lunar.day);
        calCells.push(
          '<button type="button" class="app519-cal-cell' +
            (isSel ? ' is-selected' : '') +
            (isToday ? ' is-today' : '') +
            (isSun ? ' is-sun' : '') +
            (hasDot ? ' is-ritual' : '') +
            '" data-app519-pick-day="' + dInfo.solar.day + '">' +
            (hasDot ? '<span class="ritual-dot app519-ritual-dot"></span>' : '') +
            '<span class="s-num">' + dInfo.solar.day + '</span>' +
            '<span class="l-num">' + esc(lText) + '</span>' +
          '</button>'
        );
      });

      return '<div class="app519-grid-2">' +
        '<div class="app519-block-card">' +
          '<div class="app519-block-top">' +
            '<span>THÁNG ' + info.solar.month + ' / ' + info.solar.year + '</span>' +
            '<span>NĂM ' + esc(info.canChi.year.toUpperCase()) + ' &bull; ' + esc(info.zodiac.label.toUpperCase()) + '</span>' +
          '</div>' +
          '<div class="app519-block-paper">' +
            '<div class="app519-block-weekday">' +
              '<button type="button" class="app519-block-nav-btn" id="app519PrevDay" title="Xé tờ hôm trước" aria-label="Ngày trước">&lsaquo;</button>' +
              '<span>' + esc(info.solar.weekday) + '</span>' +
              '<button type="button" class="app519-block-nav-btn" id="app519NextDay" title="Xé tờ ngày mai" aria-label="Ngày sau">&rsaquo;</button>' +
            '</div>' +
            '<div class="app519-block-body">' +
              '<div class="app519-solar-big' + (info.solar.weekdayIdx === 0 ? ' is-sunday' : '') + '">' + info.solar.day + '</div>' +
              '<div style="display:flex;justify-content:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">' +
                '<span style="font-size:0.74rem;font-weight:700;padding:3px 9px;border-radius:999px;background:' + (info.ngayHoangDao.isHoangDao ? '#ecfdf5' : '#fef2f2') + ';color:' + (info.ngayHoangDao.isHoangDao ? '#047857' : '#b91c1c') + ';">' + esc(info.ngayHoangDao.label + ' • ' + info.ngayHoangDao.starName) + '</span>' +
                (info.lunarHoliday ? '<span style="font-size:0.74rem;font-weight:700;padding:3px 9px;border-radius:999px;background:#fef2f2;color:#b91c1c;">' + esc(info.lunarHoliday) + '</span>' : '') +
                (info.solarHoliday ? '<span style="font-size:0.74rem;font-weight:700;padding:3px 9px;border-radius:999px;background:#eff6ff;color:#1d4ed8;">' + esc(info.solarHoliday) + '</span>' : '') +
              '</div>' +
              '<div class="app519-proverb">“' + esc(info.proverb) + '”</div>' +
              '<div class="app519-lunar-box">' +
                '<div class="app519-lunar-main">' +
                  '<div>' +
                    '<div style="font-size:0.72rem;font-weight:700;color:#92400e;text-transform:uppercase;">Âm lịch (UTC+7)</div>' +
                    '<div style="font-size:1.25rem;font-weight:800;color:#b91c1c;">Ngày ' + info.lunar.day + ' tháng ' + info.lunar.month + (info.lunar.leap ? ' (Nhuận)' : '') + '</div>' +
                  '</div>' +
                  '<div style="text-align:right;font-size:0.76rem;color:#78350f;font-weight:600;">Năm ' + esc(info.canChi.year) + '</div>' +
                '</div>' +
                '<div class="app519-meta-grid">' +
                  '<div class="app519-meta-cell"><div style="color:#64748b;font-size:0.7rem;">Can Chi Ngày / Tháng</div><div style="font-weight:700;color:#0f172a;margin-top:2px;">' + esc(info.canChi.day + ' • ' + info.canChi.month) + '</div></div>' +
                  '<div class="app519-meta-cell"><div style="color:#64748b;font-size:0.7rem;">Tiết Khí</div><div style="font-weight:700;color:#0f172a;margin-top:2px;">' + esc(info.tietKhi.name + (info.tietKhi.isTransitionDay ? ' (Chuyển tiết)' : '')) + '</div></div>' +
                '</div>' +
                '<div class="app519-meta-cell" style="font-size:0.76rem;">' +
                  '<div style="color:#64748b;font-size:0.7rem;margin-bottom:3px;">Giờ Hoàng Đạo trong ngày</div>' +
                  '<div style="font-weight:600;color:#0f172a;line-height:1.45;">' + esc(ghdList.join(' • ')) + '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:10px;">' +
            '<button type="button" id="app519GoToday" class="app519-btn" style="min-height:38px;background:rgba(255,255,255,0.14);color:#fef3c7;border:1px solid rgba(254,240,138,0.35);font-size:0.78rem;">Về hôm nay</button>' +
            '<button type="button" data-app519-tab="gold" class="app519-btn" style="min-height:38px;background:#fbbf24;color:#450a0a;font-size:0.78rem;">Xuất ảnh màn hình khóa</button>' +
          '</div>' +
        '</div>' +
        '<div class="app519-panel">' +
          '<div class="app519-cal-head">' +
            '<div>' +
              '<div style="font-size:1rem;font-weight:700;color:#0f172a;">Lịch Tháng ' + uiState.viewMonth + '/' + uiState.viewYear + '</div>' +
              '<div style="font-size:0.76rem;color:#64748b;">Chạm vào ngày bất kỳ để xem Lịch Block &amp; Giờ Hoàng Đạo</div>' +
            '</div>' +
            '<div style="display:flex;gap:6px;">' +
              '<button type="button" class="app519-btn app519-btn-outline" id="app519PrevMonth" style="min-height:38px;padding:0 12px;">&lsaquo; Tháng trước</button>' +
              '<button type="button" class="app519-btn app519-btn-outline" id="app519NextMonth" style="min-height:38px;padding:0 12px;">Tháng sau &rsaquo;</button>' +
            '</div>' +
          '</div>' +
          '<div class="app519-cal-grid">' +
            '<div class="app519-cal-dow">T2</div><div class="app519-cal-dow">T3</div><div class="app519-cal-dow">T4</div>' +
            '<div class="app519-cal-dow">T5</div><div class="app519-cal-dow">T6</div><div class="app519-cal-dow">T7</div>' +
            '<div class="app519-cal-dow" style="color:#dc2626;">CN</div>' +
            calCells.join('') +
          '</div>' +
          '<div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:12px;padding-top:10px;border-top:1px solid #f1f5f9;font-size:0.75rem;color:#64748b;">' +
            '<span><strong style="color:#b91c1c;">Đỏ</strong>: Chủ Nhật / Mùng 1 / Rằm</span>' +
            '<span><span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#d97706;margin-right:4px;"></span>Có ngày cúng / Ngày giỗ</span>' +
            '<span><strong style="color:#059669;">Viền xanh</strong>: Hôm nay (UTC+7)</span>' +
          '</div>' +
        '</div>' +
      '</div>';
    }

    function renderSolarConvertResultHtml(s) {
      var sToL = getDayInfo(s.day, s.month, s.year);
      return '<div style="background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:12px;">' +
        '<div style="font-size:0.74rem;font-weight:700;color:#991b1b;">KẾT QUẢ ÂM LỊCH</div>' +
        '<div style="font-size:1.2rem;font-weight:800;color:#b91c1c;margin:4px 0;">Ngày ' + sToL.lunar.day + '/' + sToL.lunar.month + '/' + sToL.lunar.year + (sToL.lunar.leap ? ' (Tháng Nhuận)' : '') + '</div>' +
        '<div style="font-size:0.8rem;color:#334155;">' + esc(sToL.solar.weekday) + ' &bull; Năm ' + esc(sToL.canChi.year) + ' &bull; Ngày ' + esc(sToL.canChi.day) + ' &bull; Tiết ' + esc(sToL.tietKhi.name) + '</div>' +
      '</div>';
    }

    function renderLunarConvertResultHtml(l) {
      var lToS = lunarToSolar(l.day, l.month, l.year, l.leap, 7);
      var lToSInfo = lToS ? getDayInfo(lToS.day, lToS.month, lToS.year) : null;
      if (!lToSInfo) {
        return '<div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;padding:12px;font-size:0.84rem;color:#9a3412;">Năm ' + l.year + ' không có tháng ' + l.month + ' nhuận. Vui lòng bỏ chọn "Tháng Nhuận".</div>';
      }
      return '<div style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:10px;padding:12px;">' +
          '<div style="font-size:0.74rem;font-weight:700;color:#047857;">KẾT QUẢ DƯƠNG LỊCH</div>' +
          '<div style="font-size:1.2rem;font-weight:800;color:#059669;margin:4px 0;">' + esc(lToSInfo.solar.weekday) + ', ' + lToSInfo.solar.day + '/' + lToSInfo.solar.month + '/' + lToSInfo.solar.year + '</div>' +
          '<div style="font-size:0.8rem;color:#334155;">Ngày ' + esc(lToSInfo.canChi.day) + ' &bull; ' + esc(lToSInfo.ngayHoangDao.label) + (lToS.clampedFrom30 ? ' &bull; (Tháng thiếu 29 ngày)' : '') + '</div>' +
        '</div>' +
        '<button type="button" id="app519JumpFromLunar" class="app519-btn app519-btn-outline" style="margin-top:10px;width:100%;">Xem trên Lịch Block</button>';
    }

    function renderConvertTab() {
      var s = uiState.convertSolar;
      var l = uiState.convertLunar;

      return '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:16px;">' +
        '<div class="app519-panel">' +
          '<h3 style="margin:0 0 6px;font-size:1rem;font-weight:700;">Dương lịch &rarr; Âm lịch (UTC+7)</h3>' +
          '<p style="margin:0 0 12px;font-size:0.8rem;color:#64748b;">Nhập ngày Dương lịch (1900–2100) để quy đổi sang Âm lịch, Can Chi &amp; Tiết Khí.</p>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr 1.2fr;gap:8px;margin-bottom:12px;">' +
            '<div><label style="font-size:0.74rem;font-weight:600;color:#475569;">Ngày</label><input type="number" min="1" max="31" id="app519ConvSDay" class="app519-input" value="' + s.day + '"></div>' +
            '<div><label style="font-size:0.74rem;font-weight:600;color:#475569;">Tháng</label><input type="number" min="1" max="12" id="app519ConvSMonth" class="app519-input" value="' + s.month + '"></div>' +
            '<div><label style="font-size:0.74rem;font-weight:600;color:#475569;">Năm</label><input type="number" min="1900" max="2100" id="app519ConvSYear" class="app519-input" value="' + s.year + '"></div>' +
          '</div>' +
          '<div id="app519ConvSolarResult">' + renderSolarConvertResultHtml(s) + '</div>' +
          '<button type="button" id="app519JumpFromSolar" class="app519-btn app519-btn-outline" style="margin-top:10px;width:100%;">Xem trên Lịch Block</button>' +
        '</div>' +
        '<div class="app519-panel">' +
          '<h3 style="margin:0 0 6px;font-size:1rem;font-weight:700;">Âm lịch &rarr; Dương lịch (UTC+7)</h3>' +
          '<p style="margin:0 0 12px;font-size:0.8rem;color:#64748b;">Tra ngày Giỗ / ngày sinh Âm lịch sang ngày Dương lịch chính xác từng năm.</p>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr 1.2fr;gap:8px;margin-bottom:10px;">' +
            '<div><label style="font-size:0.74rem;font-weight:600;color:#475569;">Ngày Âm</label><input type="number" min="1" max="30" id="app519ConvLDay" class="app519-input" value="' + l.day + '"></div>' +
            '<div><label style="font-size:0.74rem;font-weight:600;color:#475569;">Tháng Âm</label><input type="number" min="1" max="12" id="app519ConvLMonth" class="app519-input" value="' + l.month + '"></div>' +
            '<div><label style="font-size:0.74rem;font-weight:600;color:#475569;">Năm Âm</label><input type="number" min="1900" max="2100" id="app519ConvLYear" class="app519-input" value="' + l.year + '"></div>' +
          '</div>' +
          '<label style="display:inline-flex;align-items:center;gap:8px;font-size:0.84rem;font-weight:600;margin-bottom:12px;cursor:pointer;">' +
            '<input type="checkbox" id="app519ConvLLeap"' + (l.leap ? ' checked' : '') + ' style="width:18px;height:18px;"> Tháng Nhuận' +
          '</label>' +
          '<div id="app519ConvLunarResult">' + renderLunarConvertResultHtml(l) + '</div>' +
        '</div>' +
      '</div>';
    }

    function renderRitualsTab() {
      var reminders = getRitualReminders(rituals, todayParts, 30);
      var remMap = {};
      reminders.forEach(function (rm) { remMap[rm.ritual.id] = rm; });
      var activeRitual = rituals.find(function (r) { return r.id === uiState.selectedRitualId; }) || rituals[0] || null;
      var editingRitual = uiState.editingRitualId ? rituals.find(function (r) { return r.id === uiState.editingRitualId; }) : null;

      var yearTotal = rituals.reduce(function (sum, r) {
        var val = r && r.expenses && Number(r.expenses[uiState.expenseYear] || 0);
        return sum + val;
      }, 0);

      return '<div class="app519-grid-2">' +
        '<div>' +
          '<div class="app519-panel" style="margin-bottom:14px;">' +
            '<h3 style="margin:0 0 10px;font-size:0.98rem;font-weight:700;">' + (editingRitual ? 'Sửa Ngày Giỗ / Lễ Cúng' : 'Thêm Ngày Giỗ / Lễ Cúng Mới') + '</h3>' +
            '<form id="app519RitualForm" style="display:flex;flex-direction:column;gap:10px;">' +
              '<div><label style="font-size:0.74rem;font-weight:600;color:#475569;">Tên lễ cúng / Ngày giỗ *</label><input type="text" id="app519RitTitle" required class="app519-input" placeholder="VD: Giỗ Bà Nội, Cúng Tất Niên..." value="' + esc(editingRitual ? editingRitual.title : '') + '"></div>' +
              '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
                '<div><label style="font-size:0.74rem;font-weight:600;color:#475569;">Loại lịch</label>' +
                  '<select id="app519RitType" class="app519-select">' +
                    '<option value="gio"' + (!editingRitual || editingRitual.type === 'gio' ? ' selected' : '') + '>Ngày Giỗ / Cố định năm</option>' +
                    '<option value="ram"' + (editingRitual && editingRitual.type === 'ram' ? ' selected' : '') + '>Rằm hàng tháng (15 ÂL)</option>' +
                    '<option value="mung1"' + (editingRitual && editingRitual.type === 'mung1' ? ' selected' : '') + '>Mùng 1 hàng tháng (1 ÂL)</option>' +
                  '</select>' +
                '</div>' +
                '<div><label style="font-size:0.74rem;font-weight:600;color:#475569;">Nhắc trước (ngày)</label><input type="number" min="1" max="15" id="app519RitRemind" class="app519-input" value="' + (editingRitual ? (editingRitual.remindBeforeDays || 5) : 5) + '"></div>' +
              '</div>' +
              '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
                '<div><label style="font-size:0.74rem;font-weight:600;color:#475569;">Ngày Âm lịch</label><input type="number" min="1" max="30" id="app519RitDay" class="app519-input" value="' + (editingRitual ? (editingRitual.lunarDay || 1) : 15) + '"></div>' +
                '<div><label style="font-size:0.74rem;font-weight:600;color:#475569;">Tháng Âm lịch</label><input type="number" min="1" max="12" id="app519RitMonth" class="app519-input" value="' + (editingRitual ? (editingRitual.lunarMonth || 1) : 7) + '"></div>' +
              '</div>' +
              '<div><label style="font-size:0.74rem;font-weight:600;color:#475569;">Ghi chú</label><input type="text" id="app519RitNotes" class="app519-input" placeholder="VD: Làm mâm mặn, mời cô chú..." value="' + esc(editingRitual ? (editingRitual.notes || '') : '') + '"></div>' +
              '<div style="display:flex;gap:8px;">' +
                '<button type="submit" class="app519-btn app519-btn-primary" style="flex:1;">' + (editingRitual ? 'Lưu thay đổi' : '+ Lưu vào Sổ Cúng') + '</button>' +
                (editingRitual ? '<button type="button" id="app519CancelEditRit" class="app519-btn app519-btn-outline">Hủy</button>' : '') +
              '</div>' +
            '</form>' +
          '</div>' +
          '<div class="app519-panel">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">' +
              '<span style="font-size:0.86rem;font-weight:700;">Tổng chi phí cúng năm ' + esc(uiState.expenseYear) + '</span>' +
              '<select id="app519ExpYearSelect" class="app519-select" style="width:auto;min-height:36px;">' +
                [todayParts.year + 1, todayParts.year, todayParts.year - 1, todayParts.year - 2].map(function (yr) {
                  return '<option value="' + yr + '"' + (String(yr) === uiState.expenseYear ? ' selected' : '') + '>' + yr + '</option>';
                }).join('') +
              '</select>' +
            '</div>' +
            '<div style="font-size:1.45rem;font-weight:800;color:#b91c1c;">' + formatVnd(yearTotal) + '</div>' +
          '</div>' +
        '</div>' +
        '<div>' +
          '<div style="margin-bottom:12px;">' +
            rituals.map(function (r) {
              var rm = remMap[r.id] || findNextRitualOccurrence(r, jdFromDate(todayParts.day, todayParts.month, todayParts.year));
              var daysLeft = rm ? rm.daysUntil : null;
              var isSel = activeRitual && activeRitual.id === r.id;
              var badgeTxt = daysLeft === 0 ? 'Hôm nay' : (daysLeft !== null ? ('Còn ' + daysLeft + ' ngày') : '');
              var nextSolStr = rm ? ((rm.nextSolar || rm.solar).day + '/' + (rm.nextSolar || rm.solar).month + '/' + (rm.nextSolar || rm.solar).year) : '';
              return '<div class="app519-ritual-card" style="border-color:' + (isSel ? '#b91c1c' : '#e2e8f0') + ';background:' + (isSel ? '#fffdfd' : '#ffffff') + ';">' +
                '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">' +
                  '<div style="min-width:0;flex:1;cursor:pointer;" data-app519-select-rit="' + esc(r.id) + '">' +
                    '<div style="font-weight:700;font-size:0.94rem;color:#0f172a;">' + esc(r.title) + '</div>' +
                    '<div style="font-size:0.78rem;color:#64748b;margin-top:2px;">' +
                      (r.type === 'ram' ? 'Ngày 15 Âm lịch hằng tháng' : (r.type === 'mung1' ? 'Mùng 1 Âm lịch hằng tháng' : ('Ngày ' + r.lunarDay + '/' + r.lunarMonth + ' Âm lịch'))) +
                      (nextSolStr ? (' &bull; Kế tiếp: ' + nextSolStr) : '') +
                    '</div>' +
                  '</div>' +
                  '<div style="display:flex;align-items:center;gap:6px;">' +
                    (badgeTxt ? '<span style="font-size:0.72rem;font-weight:700;padding:3px 8px;border-radius:999px;background:' + (daysLeft <= 7 ? '#fef2f2' : '#f1f5f9') + ';color:' + (daysLeft <= 7 ? '#b91c1c' : '#475569') + ';">' + esc(badgeTxt) + '</span>' : '') +
                    '<button type="button" class="app519-btn app519-btn-outline" data-app519-edit-rit="' + esc(r.id) + '" style="min-height:34px;padding:0 10px;font-size:0.76rem;">Sửa</button>' +
                    '<button type="button" class="app519-btn app519-btn-outline" data-app519-del-rit="' + esc(r.id) + '" style="min-height:34px;padding:0 10px;font-size:0.76rem;color:#dc2626;">Xóa</button>' +
                  '</div>' +
                '</div>' +
              '</div>';
            }).join('') +
          '</div>' +
          (activeRitual ? renderRitualChecklistPanel(activeRitual) : '') +
        '</div>' +
      '</div>';
    }

    function renderRitualChecklistPanel(ritual) {
      var list = Array.isArray(ritual.checklist) ? ritual.checklist : [];
      var doneCount = list.filter(function (c) { return c.done; }).length;
      var estSum = list.reduce(function (s, c) { return s + (Number(c.cost) || 0); }, 0);
      var yearCost = ritual.expenses && ritual.expenses[uiState.expenseYear] != null
        ? Number(ritual.expenses[uiState.expenseYear])
        : estSum;

      return '<div class="app519-panel">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">' +
          '<div>' +
            '<div style="font-size:0.74rem;font-weight:700;color:#b91c1c;text-transform:uppercase;">Checklist đồ cúng &amp; Mâm cỗ</div>' +
            '<div style="font-size:1rem;font-weight:700;color:#0f172a;">' + esc(ritual.title) + ' (' + doneCount + '/' + list.length + ')</div>' +
          '</div>' +
          '<div style="font-size:0.82rem;font-weight:700;color:#059669;">Dự tính mâm: ' + formatVnd(estSum) + '</div>' +
        '</div>' +
        (ritual.notes ? '<div style="font-size:0.8rem;color:#475569;background:#f8fafc;padding:8px 10px;border-radius:8px;margin-bottom:10px;">' + esc(ritual.notes) + '</div>' : '') +
        '<div>' +
          list.map(function (item) {
            return '<div class="app519-chk-row">' +
              '<label style="display:flex;align-items:center;gap:8px;flex:1;cursor:pointer;">' +
                '<input type="checkbox" data-app519-chk-toggle="' + esc(ritual.id) + '" data-item-id="' + esc(item.id) + '"' + (item.done ? ' checked' : '') + ' style="width:18px;height:18px;">' +
                '<span style="' + (item.done ? 'text-decoration:line-through;color:#94a3b8;' : 'color:#0f172a;font-weight:500;') + '">' + esc(item.name) + '</span>' +
              '</label>' +
              '<span style="font-size:0.8rem;font-weight:600;color:#475569;">' + formatVnd(item.cost || 0) + '</span>' +
              '<button type="button" data-app519-chk-del="' + esc(ritual.id) + '" data-item-id="' + esc(item.id) + '" style="border:none;background:none;color:#94a3b8;cursor:pointer;font-size:1rem;padding:2px 6px;" aria-label="Xóa món">&times;</button>' +
            '</div>';
          }).join('') +
        '</div>' +
        '<form id="app519AddItemForm" style="display:grid;grid-template-columns:1fr 120px auto;gap:8px;margin-top:12px;">' +
          '<input type="text" id="app519NewItemName" required class="app519-input" placeholder="Thêm món cúng (VD: Chè, Bánh chưng...)">' +
          '<input type="number" min="0" step="1000" id="app519NewItemCost" class="app519-input" placeholder="Chi phí">' +
          '<button type="submit" class="app519-btn app519-btn-outline">+ Thêm</button>' +
        '</form>' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:14px;padding-top:12px;border-top:1px solid #f1f5f9;">' +
          '<div style="font-size:0.82rem;font-weight:600;color:#334155;">Thực chi năm ' + esc(uiState.expenseYear) + ' (VNĐ):</div>' +
          '<div style="display:flex;gap:8px;align-items:center;">' +
            '<input type="number" min="0" step="10000" id="app519RitYearCostInput" class="app519-input" style="width:150px;" value="' + yearCost + '">' +
            '<button type="button" id="app519SaveYearCostBtn" class="app519-btn app519-btn-emerald">Lưu chi phí</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }

    function renderGoldTab() {
      var famToken = encodeFamilyPayload(rituals);
      var shareUrl = (typeof window !== 'undefined' ? (window.location.origin + '/ecom?app=APP-519304&family=' + encodeURIComponent(famToken)) : '');
      return '<div class="app519-grid-2">' +
        '<div class="app519-panel">' +
          '<div style="display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;background:#fffbeb;border:1px solid #fde68a;color:#92400e;font-size:0.74rem;font-weight:700;margin-bottom:8px;">GÓI GOLD • 19.000đ / THÁNG</div>' +
          '<h3 style="margin:0 0 6px;font-size:1.05rem;font-weight:800;">Ảnh Màn hình khóa &amp; Đồng bộ Gia đình</h3>' +
          '<p style="margin:0 0 14px;font-size:0.82rem;color:#475569;line-height:1.5;">Xuất tờ Lịch Block Tết hôm nay thành ảnh dọc chuẩn <strong>1080×1920 (9:16)</strong> làm hình nền khóa điện thoại để không bao giờ quên Rằm, Mùng 1 &amp; Ngày Giỗ.</p>' +
          '<div style="display:flex;flex-direction:column;gap:10px;margin-bottom:16px;">' +
            '<button type="button" id="app519DownloadWallpaperBtn" class="app519-btn app519-btn-primary">Tải ảnh Màn hình khóa (PNG 1080×1920)</button>' +
            '<button type="button" id="app519DownloadIcsBtn" class="app519-btn app519-btn-emerald">Xuất lịch nhắc Google / Apple (.ICS)</button>' +
            '<button type="button" id="app519CopyFamilyLinkBtn" class="app519-btn app519-btn-outline">Sao chép Link đồng bộ cho cả gia đình</button>' +
            '<button type="button" id="app519ExportJsonBtn" class="app519-btn app519-btn-outline">Sao lưu Sổ Cúng (.JSON)</button>' +
          '</div>' +
          '<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px;">' +
            '<div style="font-size:0.76rem;font-weight:700;color:#0f172a;margin-bottom:6px;">Link chia sẻ nhanh cho người thân</div>' +
            '<input type="text" readonly id="app519ShareUrlInput" class="app519-input" style="font-size:0.78rem;background:#ffffff;" value="' + esc(shareUrl) + '">' +
            (uiState.statusNotice ? '<div style="margin-top:8px;font-size:0.8rem;font-weight:600;color:#059669;">' + esc(uiState.statusNotice) + '</div>' : '') +
          '</div>' +
        '</div>' +
        '<div class="app519-panel">' +
          '<div style="font-size:0.84rem;font-weight:700;color:#0f172a;margin-bottom:10px;text-align:center;">Xem trước Hình nền Khóa (9:16)</div>' +
          '<div class="app519-gold-preview-wrap">' +
            '<canvas id="app519WallpaperCanvas" width="1080" height="1920"></canvas>' +
          '</div>' +
        '</div>' +
      '</div>';
    }

    function render() {
      var backHref = opts.backHref || '/ecom';
      var bodyHtml = '';
      if (uiState.tab === 'block') bodyHtml = renderBlockTab();
      else if (uiState.tab === 'convert') bodyHtml = renderConvertTab();
      else if (uiState.tab === 'rituals') bodyHtml = renderRitualsTab();
      else bodyHtml = renderGoldTab();

      containerEl.innerHTML =
        '<div class="app519-shell">' +
          '<div class="app519-topbar">' +
            '<a href="' + esc(backHref) + '" id="app519BackStoreBtn" class="app519-back-btn">' +
              '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>' +
              '<span>Quay lại Cửa hàng /ecom</span>' +
            '</a>' +
            '<div class="app519-title-group">' +
              '<span class="app519-code-pill">APP-519304</span>' +
              '<div style="min-width:0;">' +
                '<div style="font-weight:800;font-size:1rem;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Lịch Block Âm Dương &amp; Sổ Cúng Kiếng</div>' +
                '<div style="font-size:0.75rem;color:#64748b;">Chuẩn thiên văn Việt Nam UTC+7 (1900–2100)</div>' +
              '</div>' +
            '</div>' +
            '<button type="button" class="app519-gold-pill" data-app519-tab="gold">' +
              '<span>Gold 19k/tháng &bull; Ảnh khóa &amp; Gia đình</span>' +
            '</button>' +
          '</div>' +
          renderAlertBanner() +
          '<div class="app519-tabs" role="tablist">' +
            '<button type="button" class="app519-tab' + (uiState.tab === 'block' ? ' is-active' : '') + '" data-app519-tab="block">Lịch Block Tết</button>' +
            '<button type="button" class="app519-tab' + (uiState.tab === 'convert' ? ' is-active' : '') + '" data-app519-tab="convert">Đổi Âm &harr; Dương</button>' +
            '<button type="button" class="app519-tab' + (uiState.tab === 'rituals' ? ' is-active' : '') + '" data-app519-tab="rituals">Sổ Cúng &amp; Ngày Giỗ</button>' +
            '<button type="button" class="app519-tab' + (uiState.tab === 'gold' ? ' is-active' : '') + '" data-app519-tab="gold">Gói Gold (19k)</button>' +
          '</div>' +
          bodyHtml +
        '</div>';

      bindDomEvents();
      if (uiState.tab === 'gold') {
        var canvasEl = containerEl.querySelector('#app519WallpaperCanvas');
        if (canvasEl) {
          var info = getDayInfo(uiState.selectedSolar.day, uiState.selectedSolar.month, uiState.selectedSolar.year);
          var reminders = getRitualReminders(rituals, todayParts, 30);
          renderLockScreenCanvas(canvasEl, info, reminders);
        }
      }
    }

    function bindDomEvents() {
      var backBtn = containerEl.querySelector('#app519BackStoreBtn');
      if (backBtn && typeof opts.onBackToStore === 'function') {
        backBtn.addEventListener('click', function (e) {
          e.preventDefault();
          opts.onBackToStore();
        });
      }
      Array.prototype.forEach.call(containerEl.querySelectorAll('[data-app519-tab]'), function (btn) {
        btn.addEventListener('click', function () {
          uiState.tab = btn.getAttribute('data-app519-tab') || 'block';
          render();
        });
      });
      Array.prototype.forEach.call(containerEl.querySelectorAll('[data-app519-open-ritual]'), function (btn) {
        btn.addEventListener('click', function () {
          uiState.selectedRitualId = btn.getAttribute('data-app519-open-ritual');
          uiState.tab = 'rituals';
          render();
        });
      });

      // Block Tab
      var prevDay = containerEl.querySelector('#app519PrevDay');
      var nextDay = containerEl.querySelector('#app519NextDay');
      var goToday = containerEl.querySelector('#app519GoToday');
      var prevMon = containerEl.querySelector('#app519PrevMonth');
      var nextMon = containerEl.querySelector('#app519NextMonth');
      if (prevDay) prevDay.addEventListener('click', function () { shiftSelectedDay(-1); });
      if (nextDay) nextDay.addEventListener('click', function () { shiftSelectedDay(1); });
      if (goToday) goToday.addEventListener('click', function () {
        uiState.selectedSolar = { day: todayParts.day, month: todayParts.month, year: todayParts.year };
        uiState.viewMonth = todayParts.month;
        uiState.viewYear = todayParts.year;
        render();
      });
      if (prevMon) prevMon.addEventListener('click', function () {
        if (uiState.viewMonth === 1) { uiState.viewMonth = 12; uiState.viewYear -= 1; }
        else uiState.viewMonth -= 1;
        render();
      });
      if (nextMon) nextMon.addEventListener('click', function () {
        if (uiState.viewMonth === 12) { uiState.viewMonth = 1; uiState.viewYear += 1; }
        else uiState.viewMonth += 1;
        render();
      });
      Array.prototype.forEach.call(containerEl.querySelectorAll('[data-app519-pick-day]'), function (btn) {
        btn.addEventListener('click', function () {
          var d = parseInt(btn.getAttribute('data-app519-pick-day'), 10);
          if (d) {
            uiState.selectedSolar = { day: d, month: uiState.viewMonth, year: uiState.viewYear };
            render();
          }
        });
      });

      // Converter Tab
      function bindLunarJumpBtn() {
        var jumpL = containerEl.querySelector('#app519JumpFromLunar');
        if (jumpL) jumpL.addEventListener('click', function () {
          var sol = lunarToSolar(uiState.convertLunar.day, uiState.convertLunar.month, uiState.convertLunar.year, uiState.convertLunar.leap, 7);
          if (sol) {
            uiState.selectedSolar = { day: sol.day, month: sol.month, year: sol.year };
            uiState.viewMonth = sol.month;
            uiState.viewYear = sol.year;
            uiState.tab = 'block';
            render();
          }
        });
      }

      function bindConvertInputs() {
        var sd = containerEl.querySelector('#app519ConvSDay');
        var sm = containerEl.querySelector('#app519ConvSMonth');
        var sy = containerEl.querySelector('#app519ConvSYear');
        var onSolarChange = function () {
          var rawY = parseInt(sy.value, 10);
          var d = Math.max(1, Math.min(31, parseInt(sd.value, 10) || 1));
          var m = Math.max(1, Math.min(12, parseInt(sm.value, 10) || 1));
          var y = Math.max(1900, Math.min(2100, isNaN(rawY) ? 2026 : rawY));
          uiState.convertSolar = { day: d, month: m, year: y };
          var resEl = containerEl.querySelector('#app519ConvSolarResult');
          if (resEl) {
            resEl.innerHTML = renderSolarConvertResultHtml(uiState.convertSolar);
          }
        };
        [sd, sm, sy].forEach(function (el) {
          if (el) {
            el.addEventListener('input', onSolarChange);
            el.addEventListener('change', onSolarChange);
          }
        });

        var ld = containerEl.querySelector('#app519ConvLDay');
        var lm = containerEl.querySelector('#app519ConvLMonth');
        var ly = containerEl.querySelector('#app519ConvLYear');
        var ll = containerEl.querySelector('#app519ConvLLeap');
        var onLunarChange = function () {
          var rawY = parseInt(ly.value, 10);
          var d = Math.max(1, Math.min(30, parseInt(ld.value, 10) || 1));
          var m = Math.max(1, Math.min(12, parseInt(lm.value, 10) || 1));
          var y = Math.max(1900, Math.min(2100, isNaN(rawY) ? 2026 : rawY));
          uiState.convertLunar = { day: d, month: m, year: y, leap: Boolean(ll && ll.checked) };
          var resEl = containerEl.querySelector('#app519ConvLunarResult');
          if (resEl) {
            resEl.innerHTML = renderLunarConvertResultHtml(uiState.convertLunar);
            bindLunarJumpBtn();
          }
        };
        [ld, lm, ly].forEach(function (el) {
          if (el) {
            el.addEventListener('input', onLunarChange);
            el.addEventListener('change', onLunarChange);
          }
        });
        if (ll) ll.addEventListener('change', onLunarChange);

        var jumpS = containerEl.querySelector('#app519JumpFromSolar');
        if (jumpS) jumpS.addEventListener('click', function () {
          uiState.selectedSolar = { day: uiState.convertSolar.day, month: uiState.convertSolar.month, year: uiState.convertSolar.year };
          uiState.viewMonth = uiState.convertSolar.month;
          uiState.viewYear = uiState.convertSolar.year;
          uiState.tab = 'block';
          render();
        });
        bindLunarJumpBtn();
      }
      bindConvertInputs();

      // Rituals Tab
      var ritForm = containerEl.querySelector('#app519RitualForm');
      if (ritForm) {
        ritForm.addEventListener('submit', function (e) {
          e.preventDefault();
          var title = String((containerEl.querySelector('#app519RitTitle') || {}).value || '').trim();
          if (!title) return;
          var rType = (containerEl.querySelector('#app519RitType') || {}).value || 'gio';
          var rRemind = Math.max(1, Math.min(15, parseInt((containerEl.querySelector('#app519RitRemind') || {}).value, 10) || 5));
          var rDay = rType === 'ram' ? 15 : (rType === 'mung1' ? 1 : Math.max(1, Math.min(30, parseInt((containerEl.querySelector('#app519RitDay') || {}).value, 10) || 1)));
          var rMonth = Math.max(1, Math.min(12, parseInt((containerEl.querySelector('#app519RitMonth') || {}).value, 10) || 1));
          var rNotes = String((containerEl.querySelector('#app519RitNotes') || {}).value || '').trim();

          if (uiState.editingRitualId) {
            rituals = rituals.map(function (item) {
              if (item.id !== uiState.editingRitualId) return item;
              return Object.assign({}, item, {
                title: title, type: rType, lunarDay: rDay, lunarMonth: rMonth, remindBeforeDays: rRemind, notes: rNotes
              });
            });
            uiState.selectedRitualId = uiState.editingRitualId;
            uiState.editingRitualId = null;
          } else {
            var newId = 'RIT-' + String(Date.now()).slice(-6);
            rituals.unshift({
              id: newId,
              title: title,
              type: rType,
              lunarDay: rDay,
              lunarMonth: rMonth,
              lunarLeap: false,
              remindBeforeDays: rRemind,
              enabled: true,
              notes: rNotes,
              checklist: [
                { id: 'c1', name: 'Hương, hoa tươi & trái cây', done: false, cost: 150000 },
                { id: 'c2', name: 'Mâm cỗ mặn / chay', done: false, cost: 500000 }
              ],
              expenses: {}
            });
            uiState.selectedRitualId = newId;
          }
          saveRituals(rituals);
          render();
        });
      }
      var cancelEdit = containerEl.querySelector('#app519CancelEditRit');
      if (cancelEdit) cancelEdit.addEventListener('click', function () {
        uiState.editingRitualId = null;
        render();
      });
      var expYearSel = containerEl.querySelector('#app519ExpYearSelect');
      if (expYearSel) expYearSel.addEventListener('change', function () {
        uiState.expenseYear = expYearSel.value;
        render();
      });
      Array.prototype.forEach.call(containerEl.querySelectorAll('[data-app519-select-rit]'), function (el) {
        el.addEventListener('click', function () {
          uiState.selectedRitualId = el.getAttribute('data-app519-select-rit');
          render();
        });
      });
      Array.prototype.forEach.call(containerEl.querySelectorAll('[data-app519-edit-rit]'), function (el) {
        el.addEventListener('click', function () {
          uiState.editingRitualId = el.getAttribute('data-app519-edit-rit');
          uiState.selectedRitualId = uiState.editingRitualId;
          render();
        });
      });
      Array.prototype.forEach.call(containerEl.querySelectorAll('[data-app519-del-rit]'), function (el) {
        el.addEventListener('click', function () {
          var id = el.getAttribute('data-app519-del-rit');
          rituals = rituals.filter(function (r) { return r.id !== id; });
          if (uiState.selectedRitualId === id) uiState.selectedRitualId = rituals[0] ? rituals[0].id : null;
          if (uiState.editingRitualId === id) uiState.editingRitualId = null;
          saveRituals(rituals);
          render();
        });
      });
      Array.prototype.forEach.call(containerEl.querySelectorAll('[data-app519-chk-toggle]'), function (chk) {
        chk.addEventListener('change', function () {
          var rid = chk.getAttribute('data-app519-chk-toggle');
          var iid = chk.getAttribute('data-item-id');
          rituals = rituals.map(function (r) {
            if (r.id !== rid) return r;
            return Object.assign({}, r, {
              checklist: (r.checklist || []).map(function (c) {
                return c.id === iid ? Object.assign({}, c, { done: chk.checked }) : c;
              })
            });
          });
          saveRituals(rituals);
          render();
        });
      });
      Array.prototype.forEach.call(containerEl.querySelectorAll('[data-app519-chk-del]'), function (btn) {
        btn.addEventListener('click', function () {
          var rid = btn.getAttribute('data-app519-chk-del');
          var iid = btn.getAttribute('data-item-id');
          rituals = rituals.map(function (r) {
            if (r.id !== rid) return r;
            return Object.assign({}, r, {
              checklist: (r.checklist || []).filter(function (c) { return c.id !== iid; })
            });
          });
          saveRituals(rituals);
          render();
        });
      });
      var addItemForm = containerEl.querySelector('#app519AddItemForm');
      if (addItemForm) {
        addItemForm.addEventListener('submit', function (e) {
          e.preventDefault();
          var name = String((containerEl.querySelector('#app519NewItemName') || {}).value || '').trim();
          var cost = Math.max(0, Number((containerEl.querySelector('#app519NewItemCost') || {}).value) || 0);
          if (!name || !uiState.selectedRitualId) return;
          rituals = rituals.map(function (r) {
            if (r.id !== uiState.selectedRitualId) return r;
            var nextList = (r.checklist || []).concat([{ id: 'i-' + Date.now(), name: name, done: false, cost: cost }]);
            return Object.assign({}, r, { checklist: nextList });
          });
          saveRituals(rituals);
          render();
        });
      }
      var saveCostBtn = containerEl.querySelector('#app519SaveYearCostBtn');
      if (saveCostBtn) {
        saveCostBtn.addEventListener('click', function () {
          var costVal = Math.max(0, Number((containerEl.querySelector('#app519RitYearCostInput') || {}).value) || 0);
          rituals = rituals.map(function (r) {
            if (r.id !== uiState.selectedRitualId) return r;
            var nextExp = Object.assign({}, r.expenses || {});
            nextExp[uiState.expenseYear] = costVal;
            return Object.assign({}, r, { expenses: nextExp });
          });
          saveRituals(rituals);
          render();
        });
      }

      // Gold Tab
      var dlWallpaperBtn = containerEl.querySelector('#app519DownloadWallpaperBtn');
      if (dlWallpaperBtn) {
        dlWallpaperBtn.addEventListener('click', function () {
          var c = containerEl.querySelector('#app519WallpaperCanvas');
          if (!c || !c.toDataURL) return;
          var a = document.createElement('a');
          a.href = c.toDataURL('image/png');
          a.download = 'lich-block-app519304-' + uiState.selectedSolar.day + '-' + uiState.selectedSolar.month + '.png';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          uiState.statusNotice = 'Đã tải ảnh Lịch Block 1080×1920 PNG về máy!';
          render();
        });
      }
      var dlIcsBtn = containerEl.querySelector('#app519DownloadIcsBtn');
      if (dlIcsBtn) {
        dlIcsBtn.addEventListener('click', function () {
          var ics = buildIcsCalendar(rituals, todayParts);
          var blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = 'lich-cung-kieng-app519304.ics';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
          uiState.statusNotice = 'Đã xuất file .ICS để nhập vào Google Calendar / Apple Calendar!';
          render();
        });
      }
      var copyFamBtn = containerEl.querySelector('#app519CopyFamilyLinkBtn');
      if (copyFamBtn) {
        copyFamBtn.addEventListener('click', function () {
          var inp = containerEl.querySelector('#app519ShareUrlInput');
          var val = inp ? inp.value : '';
          if (val && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(val).catch(function () {});
          }
          uiState.statusNotice = 'Đã sao chép link đồng bộ Sổ Cúng cho cả gia đình!';
          render();
        });
      }
      var expJsonBtn = containerEl.querySelector('#app519ExportJsonBtn');
      if (expJsonBtn) {
        expJsonBtn.addEventListener('click', function () {
          var blob = new Blob([JSON.stringify({ app: 'APP-519304', rituals: rituals }, null, 2)], { type: 'application/json' });
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = 'so-cung-kieng-app519304.json';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
          uiState.statusNotice = 'Đã tải bản sao lưu JSON!';
          render();
        });
      }
    }

    render();
    return {
      unmount: function () {
        containerEl.innerHTML = '';
      },
      getState: function () {
        return { tab: uiState.tab, selectedSolar: uiState.selectedSolar, ritualsCount: rituals.length };
      }
    };
  }

  return {
    FdlLunarEngine: FdlLunarEngine,
    FdlApp519304: {
      mount: mount,
      getDefaultRituals: getDefaultRituals
    }
  };
}));
