export interface Part {
  label: string;
  amount: number;
}

export interface Slice extends Part {
  /** ร้อยละแบบจำนวนเต็ม รวมกันได้ 100 พอดี */
  percent: number;
  /** ตำแหน่งบนวง เป็นร้อยละของทั้งวง */
  start: number;
  size: number;
  /** หมวดเล็กที่รวมกันเป็นชิ้นเดียว */
  folded?: Part[];
}

/** จำนวนชิ้นสูงสุดเท่ากับจำนวนสีกราฟ เกินกว่านี้รวมหมวดเล็กไว้ชิ้นสุดท้าย */
export const MAX_SLICES = 6;

/** ปัดเป็นจำนวนเต็มให้รวมได้ 100 โดยให้เศษที่มากที่สุดได้เพิ่มก่อน */
function wholePercents(amounts: number[], total: number): number[] {
  const exact = amounts.map((a) => (a * 100) / total);
  const out = exact.map(Math.floor);
  const spare = 100 - out.reduce((a, b) => a + b, 0);
  exact
    .map((e, i) => [e - Math.floor(e), i] as const)
    .sort((a, b) => b[0] - a[0])
    .slice(0, spare)
    .forEach(([, i]) => {
      out[i] = (out[i] ?? 0) + 1;
    });
  return out;
}

/** ยอดติดลบ (คืนเงินมากกว่าที่รับ) วาดเป็นชิ้นไม่ได้ แยกไว้ใน negative ยอดรวมยังนับอยู่ */
export function donutOf(parts: Part[]) {
  const total = parts.reduce((sum, p) => sum + p.amount, 0);
  const sorted = parts.filter((p) => p.amount > 0).sort((a, b) => b.amount - a.amount);
  const shown: (Part & { folded?: Part[] })[] = sorted.slice(0, MAX_SLICES);
  if (sorted.length > MAX_SLICES) {
    const rest = sorted.slice(MAX_SLICES - 1);
    shown[MAX_SLICES - 1] = {
      label: `ที่เหลือ ${rest.length} หมวด`,
      amount: rest.reduce((sum, p) => sum + p.amount, 0),
      folded: rest,
    };
  }
  const positive = shown.reduce((sum, p) => sum + p.amount, 0);
  const percents = wholePercents(
    shown.map((p) => p.amount),
    positive || 1,
  );
  let start = 0;
  const slices: Slice[] = shown.map((p, i) => {
    const size = (p.amount * 100) / positive;
    const slice = { ...p, percent: percents[i] ?? 0, start, size };
    start += size;
    return slice;
  });
  return { total, slices, negative: parts.filter((p) => p.amount < 0) };
}
