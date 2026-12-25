'use client';

import { cn, List, ListItem } from '@pongpakbn/ui';
import { Header } from '../_components/Header';
import { CARD, Page, RouterLink, ruled } from '../_components/ui';
import { MORE } from '../_lib/menu';

export default function MorePage() {
  return (
    <Page>
      <Header title="เพิ่มเติม" />
      <div className={cn(CARD, 'overflow-hidden')}>
        <List divided={false} className={cn(ruled, '[&_li>*]:px-inset-lg [&_li>*]:py-inset-md')}>
          {MORE.map(({ href, label, hint, Icon }) => (
            <ListItem
              key={href}
              href={href}
              linkAs={RouterLink}
              title={label}
              description={hint}
              leading={<Icon />}
            />
          ))}
        </List>
      </div>
    </Page>
  );
}
