/** ช่องเบอร์โทรในตั้งค่าใส่ได้หลายเบอร์ คั่นด้วยจุลภาค ทับ หรือคำว่า หรือ */
export const phonesOf = (text: string) =>
  text
    .split(/,|\/|หรือ/)
    .map((label) => ({ label: label.trim(), href: `tel:${label.replace(/[^\d+]/g, '')}` }))
    .filter((p) => p.href.length > 'tel:'.length);
