import { PhoneIcon } from '@pongpakbn/icons';
import { Button } from '@pongpakbn/ui';
import { Fragment } from 'react';
import { phonesOf } from '../_lib/contact';

/** ปุ่มโทรทุกเบอร์ */
export const Phones = ({ phone, secondary = false }: { phone: string; secondary?: boolean }) =>
  phonesOf(phone).map((p) => (
    <Button key={p.href} asChild size="lg" fullWidth variant={secondary ? 'secondary' : 'primary'}>
      <a href={p.href}>
        <PhoneIcon size="sm" />
        โทร {p.label}
      </a>
    </Button>
  ));

/** เบอร์แบบข้อความบรรทัดเดียว ใช้ตอนที่ลูกค้าไม่จำเป็นต้องโทร */
export const PhoneLine = ({ phone }: { phone: string }) => {
  const list = phonesOf(phone);
  if (list.length === 0) return null;
  return (
    <p className="text-body-sm text-text-secondary">
      มีปัญหาเรื่องการโอน โทร{' '}
      {list.map((p, i) => (
        <Fragment key={p.href}>
          {i > 0 && ' หรือ '}
          <a href={p.href} className="wds-focus-ring whitespace-nowrap underline">
            {p.label}
          </a>
        </Fragment>
      ))}
    </p>
  );
};
