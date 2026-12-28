const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const UNIT_SCALES = ['', 'nghìn', 'triệu'];

function readThreeDigits(num, readZeroHundred = false) {
  const hundreds = Math.floor(num / 100);
  const tens = Math.floor((num % 100) / 10);
  const units = num % 10;
  const parts = [];

  if (hundreds > 0 || readZeroHundred) {
    parts.push(`${DIGITS[hundreds]} trăm`);
    if (tens === 0 && units > 0) {
      parts.push('linh');
    }
  }

  if (tens > 1) {
    parts.push(`${DIGITS[tens]} mươi`);
    if (units === 1) parts.push('mốt');
    else if (units === 5) parts.push('lăm');
    else if (units > 0) parts.push(DIGITS[units]);
  } else if (tens === 1) {
    parts.push('mười');
    if (units === 5) parts.push('lăm');
    else if (units > 0) parts.push(DIGITS[units]);
  } else if (units > 0) {
    parts.push(DIGITS[units]);
  }

  return parts.join(' ');
}

function readUnderBillion(n, hasHigherBlock = false) {
  if (n === 0) return '';
  const groups = [
    n % 1000,
    Math.floor(n / 1000) % 1000,
    Math.floor(n / 1000000) % 1000,
  ];
  let highestIdx = -1;
  for (let i = 2; i >= 0; i -= 1) {
    if (groups[i] > 0) {
      highestIdx = i;
      break;
    }
  }
  const parts = [];
  for (let i = 2; i >= 0; i -= 1) {
    const val = groups[i];
    if (val === 0) continue;
    const readZeroHundred = hasHigherBlock || i < highestIdx;
    const words = readThreeDigits(val, readZeroHundred);
    if (words) {
      parts.push(UNIT_SCALES[i] ? `${words} ${UNIT_SCALES[i]}` : words);
    }
  }
  return parts.join(' ');
}

export function numberToVietnameseWords(amount) {
  const num = Math.round(Number(amount));
  if (!Number.isFinite(num) || num === 0) {
    return 'Không đồng';
  }

  const isNegative = num < 0;
  let remaining = Math.abs(num);
  const billionBlocks = [];

  while (remaining > 0) {
    billionBlocks.push(remaining % 1000000000);
    remaining = Math.floor(remaining / 1000000000);
  }

  const parts = [];
  const topBlockIdx = billionBlocks.length - 1;
  for (let i = topBlockIdx; i >= 0; i -= 1) {
    const blockVal = billionBlocks[i];
    if (blockVal === 0) continue;
    const hasHigherBlock = i < topBlockIdx;
    const blockWords = readUnderBillion(blockVal, hasHigherBlock);
    if (blockWords) {
      const tySuffix = i > 0 ? ` ${Array(i).fill('tỷ').join(' ')}` : '';
      parts.push(`${blockWords}${tySuffix}`);
    }
  }

  const joined = `${isNegative ? 'âm ' : ''}${parts.join(' ').replace(/\s+/g, ' ').trim()} đồng`;
  return joined.charAt(0).toUpperCase() + joined.slice(1);
}
