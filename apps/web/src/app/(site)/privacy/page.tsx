import { DEFAULT_SETTINGS } from '@rkn/shared';
import type { Metadata } from 'next';
import { Phones } from '../_components/Phones';
import { SimplePage } from '../_components/SimplePage';
import { loadSite } from '../_lib/api';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'นโยบายข้อมูลส่วนตัว เรือนเข็มน้ำ' };

// แก้ระยะเวลาเก็บหรือที่เก็บข้อมูลในระบบเมื่อไร ต้องแก้หน้านี้ให้ตรงด้วย
const SECTIONS = [
  {
    title: 'เราเก็บอะไร',
    items: [
      'ชื่อและเบอร์โทรของผู้จอง วันเข้าพัก จำนวนคน และที่พักที่จอง',
      'รูปสลิปมัดจำที่แนบมา และเลขอ้างอิงการโอนที่อยู่ใน QR บนสลิป',
      'ยอดเงินที่รับและคืน และบันทึกว่าใครแก้การจองเมื่อไร',
      'เรื่องที่คุณบอกเราไว้เพื่อเตรียมที่พัก เช่น มาถึงค่ำ',
    ],
  },
  {
    title: 'เอาไปใช้ทำอะไร',
    items: [
      'กันวัน ติดต่อเรื่องการจอง ตรวจเงินมัดจำ และคืนเงิน',
      'กันการใช้สลิปใบเดิมซ้ำ',
      'ไม่ส่งโฆษณา และไม่ขายข้อมูลให้ใคร',
    ],
  },
  {
    title: 'เก็บที่ไหน ใครเห็นบ้าง',
    items: [
      'เก็บในเครื่องของที่พัก คนที่ดูแลที่พักเท่านั้นที่เปิดดูได้',
      'ข้อความแจ้งเตือนภายในของเราส่งผ่าน LINE มีชื่อผู้จองและวันเข้าพัก ไม่มีเบอร์โทรและรูปสลิป',
      'เว็บนี้ส่งข้อมูลผ่านบริการของ Cloudflare ซึ่งใช้ที่อยู่อินเทอร์เน็ตของคุณกันการจองก่อกวนด้วย',
      'สำเนาสำรองที่เก็บนอกที่พักเข้ารหัสไว้',
    ],
  },
  {
    title: 'เก็บนานแค่ไหน',
    items: [
      'รูปสลิปลบหลังวันออกจากที่พัก 90 วัน',
      'สำเนาสำรองประจำวันที่เก็บนอกที่พักลบเมื่อครบ 90 วัน รูปที่ลบจากระบบแล้วจึงอาจอยู่ในสำเนาต่ออีกระยะหนึ่ง',
      'ข้อมูลการจองและเลขอ้างอิงการโอนเก็บไว้เป็นหลักฐานรายรับ จนกว่าคุณจะขอให้ลบและไม่มีเหตุที่ต้องเก็บต่อ',
    ],
  },
  {
    title: 'ในเครื่องของคุณ',
    items: ['เว็บจำลิงก์การจองล่าสุดไว้ในเบราว์เซอร์ เพื่อให้กลับมาแนบสลิปต่อได้ ไม่ใช้คุกกี้ติดตาม'],
  },
];

export default async function PrivacyPage() {
  const site = await loadSite();
  return (
    <SimplePage>
      <main className="grid gap-stack-xl">
        <h1 className="wabi-title">นโยบายข้อมูลส่วนตัว</h1>
        {SECTIONS.map(({ title, items }) => (
          <section key={title} className="grid gap-stack-sm">
            <h2 className="wabi-title-sm">{title}</h2>
            <ul className="grid list-disc gap-stack-xs ps-inset-lg">
              {items.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </section>
        ))}
        <section className="grid gap-stack-sm">
          <h2 className="wabi-title-sm">ขอดู แก้ หรือลบข้อมูล</h2>
          <p>โทรหาเรา บอกชื่อและเบอร์ที่ใช้จอง</p>
          <Phones phone={site?.phone ?? DEFAULT_SETTINGS.sitePhone} secondary />
        </section>
      </main>
    </SimplePage>
  );
}
