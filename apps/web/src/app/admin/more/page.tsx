'use client';

import Link from 'next/link';
import { Icon, MORE } from '../_components/Nav';

export default function MorePage() {
  return (
    <main className="narrow">
      <h1>เพิ่มเติม</h1>
      <ul className="list menu">
        {MORE.map(([href, label, icon]) => (
          <li key={href}>
            <Link href={href}>
              <Icon d={icon} />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
