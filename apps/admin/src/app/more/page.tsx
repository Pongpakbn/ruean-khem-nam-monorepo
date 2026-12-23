'use client';

import { List, ListItem, PageHeader } from '@pongpakbn/ui';
import { ThemeButton } from '../_components/Shell';
import { RouterLink } from '../_components/ui';
import { MORE } from '../_lib/menu';

export default function MorePage() {
  return (
    <main className="mx-auto max-w-prose p-inset-md">
      <PageHeader title="เพิ่มเติม" />
      <List>
        {MORE.map(({ href, label, Icon }) => (
          <ListItem key={href} href={href} linkAs={RouterLink} title={label} leading={<Icon />} />
        ))}
        <ListItem title="สีหน้าจอ" trailing={<ThemeButton />} />
      </List>
    </main>
  );
}
