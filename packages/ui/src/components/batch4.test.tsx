import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WdsProvider } from '../i18n/provider.tsx';
import { expectNoAxeViolations } from '../test/axe.ts';
import { BottomNavigation } from './bottom-navigation.tsx';
import { List, ListItem } from './list.tsx';
import {
  Sidebar,
  SidebarBrand,
  SidebarFrame,
  SidebarGroup,
  SidebarInset,
  SidebarInsetHeader,
  SidebarItem,
} from './sidebar.tsx';
import { Switch } from './switch.tsx';

const items = [
  { label: 'ภาพรวม', href: '/', current: true },
  { label: 'โปรเจกต์', href: '/projects' },
  { label: 'รายงาน', href: '/reports' },
];

describe('List / ListItem', () => {
  it('link rows: one focusable link per row, current page marked, chevron decorative', () => {
    render(
      <List>
        <ListItem title="บัญชี" href="/account" current />
        <ListItem title="ความปลอดภัย" href="/security" />
      </List>,
    );
    const link = screen.getByRole('link', { name: 'บัญชี' });
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('with a trailing control, the control is the interactive element', async () => {
    render(
      <List>
        <ListItem title="โหมดมืด" trailing={<Switch label="โหมดมืด" />} />
      </List>,
    );
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByRole('switch', { name: 'โหมดมืด' })).toBeInTheDocument();
  });

  it('button rows call onClick; server-renderable', async () => {
    const onClick = vi.fn();
    render(
      <List>
        <ListItem title="ออกจากระบบ" onClick={onClick} />
      </List>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'ออกจากระบบ' }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(
      renderToString(
        <List>
          <ListItem title="A" href="/a" />
        </List>,
      ),
    ).toContain('role="list"');
  });

  it('has no axe violations', async () => {
    const { container } = render(
      <List>
        <ListItem title="A" description="รายละเอียด" href="/a" meta="3" />
        <ListItem title="B" trailing={<Switch label="B" />} />
      </List>,
    );
    await expectNoAxeViolations(container);
  });
});

describe('Sidebar', () => {
  const sidebar = (props = {}) => (
    <Sidebar header="Atlas" {...props}>
      <SidebarGroup label="งาน">
        <SidebarItem label="ภาพรวม" href="/" icon={<svg />} current />
        <SidebarItem label="โปรเจกต์" href="/projects" icon={<svg />} />
      </SidebarGroup>
    </Sidebar>
  );

  it('is a labelled nav; collapsing keeps labels for screen readers and toggles aria-expanded', async () => {
    render(sidebar());
    const toggle = screen.getByRole('button', { name: 'ย่อแถบเมนู' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'ขยายแถบเมนู' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.getByRole('link', { name: 'ภาพรวม' })).toHaveAttribute('aria-current', 'page'); // label still in the name
    expect(screen.getByText('งาน')).toHaveClass('sr-only');
  });

  it('has no axe violations (expanded and collapsed)', async () => {
    const { container } = render(
      <div>
        {sidebar()}
        {sidebar({ defaultCollapsed: true, label: 'เมนูรอง' })}
      </div>,
    );
    await expectNoAxeViolations(container);
  });

  it('item without href is a button; disabled items stay named but cannot be activated', async () => {
    const onReview = vi.fn();
    const onLink = vi.fn();
    render(
      <Sidebar collapsible={false} action={<button type="button">เพิ่ม</button>}>
        <SidebarGroup>
          <SidebarItem label="ทบทวน" icon={<svg />} onClick={onReview} badge="3" />
          <SidebarItem
            label="บทความ"
            href="/article"
            icon={<svg />}
            disabled
            onClick={onLink}
            title="ต้องต่อเน็ต"
          />
          <SidebarItem label="ตั้งค่า" icon={<svg />} disabled />
        </SidebarGroup>
      </Sidebar>,
    );
    await userEvent.click(screen.getByRole('button', { name: /ทบทวน/ }));
    expect(onReview).toHaveBeenCalledTimes(1);
    const link = screen.getByRole('link', { name: 'บทความ' });
    expect(link).toHaveAttribute('aria-disabled', 'true');
    expect(link).toHaveAttribute('tabindex', '-1');
    await userEvent.click(link);
    expect(onLink).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'ตั้งค่า' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'เพิ่ม' })).toBeInTheDocument(); // action slot
  });

  it('SidebarBrand: tile + name; the name is visually hidden but still read in the rail', () => {
    render(
      <Sidebar defaultCollapsed header={<SidebarBrand icon={<svg />} name="Atlas" />}>
        <SidebarGroup>
          <SidebarItem label="ภาพรวม" href="/" icon={<svg />} />
        </SidebarGroup>
      </Sidebar>,
    );
    expect(screen.getByText('Atlas')).toHaveClass('sr-only');
  });

  it('SidebarBrand logo: the product artwork without the tile, decorative, the name still labels it', async () => {
    const { container } = render(
      <Sidebar
        defaultCollapsed
        header={
          <SidebarBrand
            logo={<img src="/logo.png" alt="" width={34} height={28} />}
            name="riphsa"
          />
        }
      >
        <SidebarGroup>
          <SidebarItem label="คลัง" href="/" icon={<svg />} />
        </SidebarGroup>
      </Sidebar>,
    );
    const box = container.querySelector('[data-slot="sidebar-brand-logo"]');
    expect(box).toHaveAttribute('aria-hidden', 'true');
    expect(box).not.toHaveClass('bg-action-primary-default');
    expect(box?.querySelector('img')).toHaveAttribute('src', '/logo.png');
    expect(screen.getByText('riphsa')).toHaveClass('sr-only');
    await expectNoAxeViolations(container);
  });

  it('collapseBelow hides the collapse toggle in the rail', () => {
    render(
      <Sidebar collapseBelow="xl">
        <SidebarGroup>
          <SidebarItem label="ภาพรวม" href="/" icon={<svg />} />
        </SidebarGroup>
      </Sidebar>,
    );
    expect(screen.getByRole('button', { name: 'ย่อแถบเมนู' })).toHaveClass('max-xl:hidden');
  });

  it('SidebarFrame inset: the sidebar loses its border, the content becomes a rounded panel from the breakpoint up', async () => {
    const { container } = render(
      <SidebarFrame variant="inset">
        <Sidebar collapsible={false}>
          <SidebarGroup>
            <SidebarItem label="ภาพรวม" href="/" icon={<svg />} current />
          </SidebarGroup>
        </Sidebar>
        <SidebarInset>
          <main>เนื้อหา</main>
        </SidebarInset>
      </SidebarFrame>,
    );
    const frame = container.querySelector('[data-slot="sidebar-frame"]');
    expect(frame).toHaveAttribute('data-variant', 'inset');
    expect(frame).toHaveClass('lg:bg-surface-sunken');
    expect(container.querySelector('[data-slot="sidebar"]')).toHaveClass(
      'border-e-0',
      'bg-transparent',
    );
    expect(container.querySelector('[data-slot="sidebar-inset"]')).toHaveClass(
      'lg:rounded-container-lg',
      'lg:my-(--wds-sidebar-inset-gap)',
      'lg:overflow-y-auto',
    );
    expect(frame).toHaveAttribute('data-scroll', 'panel');
    await expectNoAxeViolations(container);
  });

  it('SidebarFrame inset with scroll="document": the panel clips instead of scrolling', () => {
    const { container } = render(
      <SidebarFrame variant="inset" scroll="document">
        <SidebarInset>เนื้อหา</SidebarInset>
      </SidebarFrame>,
    );
    const panel = container.querySelector('[data-slot="sidebar-inset"]');
    expect(panel).toHaveClass('lg:overflow-clip');
    expect(panel).not.toHaveClass('lg:overflow-y-auto');
  });

  it('SidebarFrame default (or no frame): flush content, sidebar keeps its border', () => {
    const { container } = render(
      <SidebarFrame breakpoint="xl">
        <Sidebar collapsible={false}>
          <SidebarGroup>
            <SidebarItem label="ภาพรวม" href="/" icon={<svg />} />
          </SidebarGroup>
        </Sidebar>
        <SidebarInset>เนื้อหา</SidebarInset>
      </SidebarFrame>,
    );
    expect(container.querySelector('[data-slot="sidebar"]')).toHaveClass('border-e');
    expect(container.querySelector('[data-slot="sidebar-inset"]')?.className).not.toMatch(
      /rounded/,
    );
  });

  describe('frame-managed sidebar (SidebarFrame sidebar + SidebarInsetHeader)', () => {
    const realMatchMedia = window.matchMedia;
    const setViewport = (desktop: boolean) => {
      window.matchMedia = ((query: string) => ({
        // min-width queries match on desktop; max-width ones (the auto-collapse check) never do here.
        matches: desktop && query.includes('min-width'),
        media: query,
        onchange: null,
        addListener() {},
        removeListener() {},
        addEventListener() {},
        removeEventListener() {},
        dispatchEvent: () => false,
      })) as unknown as typeof window.matchMedia;
    };
    afterEach(() => {
      window.matchMedia = realMatchMedia;
      window.localStorage.clear();
    });
    const App = () => (
      <SidebarFrame
        variant="inset"
        storageKey="test:collapsed"
        sidebar={
          <Sidebar>
            <SidebarGroup>
              <SidebarItem label="ภาพรวม" href="#home" icon={<svg />} current />
              <SidebarItem label="ตั้งค่า" icon={<svg />} onClick={() => {}} />
            </SidebarGroup>
          </Sidebar>
        }
      >
        <SidebarInset>
          <SidebarInsetHeader title="ภาพรวม">
            <button type="button">ค้นหา</button>
          </SidebarInsetHeader>
          <main>เนื้อหา</main>
        </SidebarInset>
      </SidebarFrame>
    );

    it('desktop: the header trigger collapses the sidebar, remembers it, and the sidebar has no own toggle', async () => {
      setViewport(true);
      const { container } = render(<App />);
      expect(screen.getByRole('heading', { level: 1, name: 'ภาพรวม' })).toBeInTheDocument();
      const header = container.querySelector('[data-slot="sidebar-inset-header"]')!;
      expect(header.closest('[data-slot="sidebar-inset"]')).not.toBeNull(); // the header lives in the panel, not across the page
      expect(container.querySelectorAll('[data-slot="sidebar"]')).toHaveLength(1);
      expect(screen.queryByRole('button', { name: 'ย่อแถบเมนู', expanded: true })).toBe(
        within(header as HTMLElement).getByRole('button', { name: 'ย่อแถบเมนู' }),
      );
      await userEvent.click(
        within(header as HTMLElement).getByRole('button', { name: 'ย่อแถบเมนู' }),
      );
      expect(container.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
        'data-collapsed',
        'true',
      );
      expect(window.localStorage.getItem('test:collapsed')).toBe('true');
      expect(
        within(header as HTMLElement).getByRole('button', { name: 'ขยายแถบเมนู' }),
      ).toHaveAttribute('aria-expanded', 'false');
      await expectNoAxeViolations(container);
    });

    it('below the breakpoint: the trigger opens the sidebar in a drawer, and choosing an item closes it', async () => {
      setViewport(false);
      render(<App />);
      await userEvent.click(screen.getByRole('button', { name: 'เปิดเมนู' }));
      const drawer = await screen.findByRole('dialog', { name: 'เมนูหลัก' });
      const settings = within(drawer).getByRole('button', { name: 'ตั้งค่า' });
      expect(drawer.querySelector('[data-slot="sidebar"]')).toHaveAttribute(
        'data-collapsed',
        'false',
      );
      await userEvent.click(settings);
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'เมนูหลัก' })).not.toBeInTheDocument(),
      );
    });
  });

  it('the current item has no indicator bar; it is marked by aria-current only', async () => {
    const { container } = render(
      <Sidebar collapsible={false}>
        <SidebarGroup>
          <SidebarItem label="ภาพรวม" icon={<svg />} onClick={() => {}} current />
        </SidebarGroup>
      </Sidebar>,
    );
    expect(container.querySelector('[data-slot="sidebar-indicator"]')).toBeNull();
    expect(screen.getByRole('button', { name: 'ภาพรวม' })).toHaveAttribute('aria-current', 'page');
  });

  it('collapseBelow: rail below the breakpoint by CSS only, labels stay accessible', async () => {
    const { container } = render(
      <Sidebar collapsible={false} collapseBelow="xl" action={<button type="button">เพิ่ม</button>}>
        <SidebarGroup label="งาน">
          <SidebarItem label="ภาพรวม" href="/" icon={<svg />} current badge="2" />
        </SidebarGroup>
      </Sidebar>,
    );
    const root = container.querySelector('[data-slot="sidebar"]');
    expect(root).toHaveAttribute('data-collapse-below', 'xl');
    expect(root).toHaveClass('w-(--wds-nav-sidebar-rail-width)', 'xl:w-(--wds-nav-sidebar-width)');
    expect(screen.getByText('ภาพรวม')).toHaveClass('max-xl:sr-only');
    expect(screen.getByText('งาน')).toHaveClass('max-xl:sr-only');
    expect(screen.getByRole('button', { name: 'เพิ่ม' }).parentElement).toHaveClass('max-xl:hidden');
    expect(screen.getByRole('link', { name: /ภาพรวม/ })).toHaveAttribute('aria-current', 'page');
    await expectNoAxeViolations(container);
  });
});

describe('BottomNavigation', () => {
  it('labelled landmark, visible labels, current page marked', () => {
    render(<BottomNavigation label="เมนูหลัก" items={items.map((i) => ({ ...i, icon: <svg /> }))} />);
    const nav = screen.getByRole('navigation', { name: 'เมนูหลัก' });
    expect(within(nav).getByRole('link', { name: 'ภาพรวม' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByText('รายงาน')).toBeVisible();
  });

  it('warns in development when given more than 5 destinations', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      render(
        <BottomNavigation
          label="x"
          items={Array.from({ length: 6 }, (_, i) => ({
            label: `${i}`,
            href: `/${i}`,
            icon: <svg />,
          }))}
        />,
      );
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('3–5 items'));
    } finally {
      warn.mockRestore();
    }
  });

  it('has no axe violations', async () => {
    const { container } = render(
      <BottomNavigation label="เมนูหลัก" items={items.map((i) => ({ ...i, icon: <svg /> }))} />,
    );
    await expectNoAxeViolations(container);
  });
});
