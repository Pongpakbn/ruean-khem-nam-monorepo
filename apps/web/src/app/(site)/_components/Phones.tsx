import { PhoneIcon } from '@pongpakbn/icons';
import { Button } from '@pongpakbn/ui';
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
