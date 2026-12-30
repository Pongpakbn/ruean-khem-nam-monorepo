import type { PublicSite } from '@rkn/shared';
import { PhoneIcon } from '@rkn/ui/icons';
import { phonesOf } from '../_lib/contact';
import { FacebookIcon, TikTokIcon } from './SocialIcons';

const LINK =
  'wds-focus-ring inline-flex min-h-touch-target items-center gap-inline-xs rounded-control-sm text-body-sm text-text-secondary';
const TEXT = `${LINK} hover:text-text-primary hover:underline`;
const ROUND = `${LINK} min-w-touch-target justify-center rounded-full border border-border-subtle transition-colors`;

export const SiteFooter = ({
  site,
}: {
  site: Pick<PublicSite, 'phone' | 'facebook' | 'tiktok'>;
}) => {
  // สีของแบรนด์ขึ้นตอนชี้ ปกติใช้โทนเดียวกับเว็บ
  const social = [
    {
      href: site.facebook,
      name: 'Facebook',
      Icon: FacebookIcon,
      color: 'hover:border-[#1877f2] hover:text-[#1877f2]',
    },
    {
      href: site.tiktok,
      name: 'TikTok',
      Icon: TikTokIcon,
      color: 'hover:border-[#fe2c55] hover:text-[#fe2c55]',
    },
  ].filter(({ href }) => href);
  return (
    <footer className="band end grid gap-stack-lg border-t border-border-subtle">
      <div className="flex flex-wrap items-end justify-between gap-stack-md">
        <div className="grid gap-stack-xs">
          <p className="wabi-title-sm">เรือนเข็มน้ำ</p>
          <p className="text-body-sm text-text-secondary">ที่พักริมลำธาร กะปง พังงา · รับคืนละกลุ่มเดียว</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-inline-lg gap-y-stack-xs">
          {phonesOf(site.phone).map((p) => (
            <a key={p.href} href={p.href} aria-label={`โทร ${p.label}`} className={TEXT}>
              <PhoneIcon size="sm" />
              {p.label}
            </a>
          ))}
          {social.length > 0 && (
            <div className="flex gap-inline-sm">
              {social.map(({ href, name, Icon, color }) => (
                <a
                  key={name}
                  href={href}
                  rel="noreferrer"
                  aria-label={name}
                  className={`${ROUND} ${color}`}
                >
                  <Icon />
                </a>
              ))}
            </div>
          )}
          <a href="/privacy" className={TEXT}>
            นโยบายข้อมูลส่วนตัว
          </a>
        </div>
      </div>
    </footer>
  );
};
