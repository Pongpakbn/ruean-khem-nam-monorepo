import { Button } from '@pongpakbn/ui';
import Link from 'next/link';
import { Phones } from './Phones';

/** หน้าจองที่ไม่มีฟอร์มให้กรอก บอกเหตุผล แล้วให้เลือกวันใหม่หรือโทร */
export const NoStay = ({ title, text, phone }: { title: string; text: string; phone: string }) => (
  <div className="grid gap-stack-lg">
    <h1 className="wabi-title">{title}</h1>
    <p>{text}</p>
    <div className="grid gap-stack-sm">
      <Button asChild size="lg" fullWidth>
        <Link href="/#dates">เลือกวันใหม่</Link>
      </Button>
      <Phones phone={phone} secondary />
    </div>
  </div>
);

export const TAKEN = {
  title: 'วันไม่ว่างแล้ว',
  text: 'คืนที่เลือกมีคนจองหรือปิดไปแล้ว เลือกวันใหม่หรือโทรถามเราได้',
};
