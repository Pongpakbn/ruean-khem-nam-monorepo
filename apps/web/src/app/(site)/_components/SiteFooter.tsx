import type { PublicSite } from '@rkn/shared';
import { phonesOf } from '../_lib/contact';

export const SiteFooter = ({
  site,
}: {
  site: Pick<PublicSite, 'phone' | 'facebook' | 'tiktok'>;
}) => (
  <footer className="band end grid gap-stack-lg border-t border-border-subtle">
    <div className="flex flex-wrap items-end justify-between gap-stack-md">
      <div className="grid gap-stack-xs">
        <p className="wabi-title-sm">เรือนเข็มน้ำ</p>
        <p className="text-body-sm text-text-secondary">ที่พักริมลำธาร กะปง พังงา · รับคืนละกลุ่มเดียว</p>
      </div>
      <div className="flex flex-wrap gap-x-inline-lg gap-y-stack-xs">
        {[
          ...phonesOf(site.phone).map((p) => ({ href: p.href, label: `โทร ${p.label}` })),
          { href: site.facebook, label: 'Facebook' },
          { href: site.tiktok, label: 'TikTok' },
          { href: '/privacy', label: 'นโยบายข้อมูลส่วนตัว' },
        ]
          .filter(({ href }) => href)
          .map(({ href, label }) => (
            <a
              key={href}
              href={href}
              rel="noreferrer"
              className="wds-focus-ring inline-flex min-h-touch-target items-center rounded-control-sm text-body-sm text-text-secondary hover:text-text-primary hover:underline"
            >
              {label}
            </a>
          ))}
      </div>
    </div>
  </footer>
);
