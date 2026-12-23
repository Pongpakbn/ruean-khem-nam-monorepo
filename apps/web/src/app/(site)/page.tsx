import { ExternalLinkIcon, MessageCircleIcon, PhoneIcon } from '@pongpakbn/icons';
import { Button, Card, List, ListItem, SectionCard } from '@pongpakbn/ui';
import { addMonths, baht, DEFAULT_SETTINGS, type PublicSite, todayInThailand } from '@rkn/shared';
import type { Metadata } from 'next';
import Image, { type StaticImageData } from 'next/image';
import { Availability } from './_components/Availability';
import { Gallery } from './_components/Gallery';
import { Hero } from './_components/Hero';
import { SiteNav } from './_components/SiteNav';
import { Tour } from './_components/Tour';
import cabin from './_img/cabin.webp';
import kitchen from './_img/kitchen.webp';
import rock from './_img/rock.webp';
import yard from './_img/yard.webp';
import { loadCalendar, loadSite } from './_lib/api';
import { phonesOf } from './_lib/contact';
import { monthEnd, monthOf } from './_lib/month';

// วันว่างเปลี่ยนได้ตลอด ต้องอ่านใหม่ทุกครั้งที่เปิด
export const dynamic = 'force-dynamic';

/** หัวข้อของแต่ละช่วง */
const H2 = 'text-heading-xl md:text-display-md';
const PLACE = 'ที่พักริมลำธาร กะปง พังงา';

/** API ต่อไม่ได้ หน้าเว็บยังต้องมีเบอร์ให้โทร */
const FALLBACK = {
  headline: DEFAULT_SETTINGS.siteHeadline,
  intro: DEFAULT_SETTINGS.siteIntro,
  phone: DEFAULT_SETTINGS.sitePhone,
  line: DEFAULT_SETTINGS.siteLine,
  facebook: DEFAULT_SETTINGS.siteFacebook,
  tiktok: DEFAULT_SETTINGS.siteTiktok,
  map: DEFAULT_SETTINGS.siteMap,
  photos: [],
  prices: null,
  policy: null,
};
type Site = PublicSite | typeof FALLBACK;

export async function generateMetadata(): Promise<Metadata> {
  const { headline } = (await loadSite()) ?? FALLBACK;
  const description = [headline, `${PLACE} ดูวันว่างแล้วโทรหรือทักมาจอง`].filter(Boolean).join(' ');
  return {
    title: `เรือนเข็มน้ำ ${PLACE}`,
    description,
    openGraph: { title: 'เรือนเข็มน้ำ', description, locale: 'th_TH', type: 'website' },
  };
}

/** ภาพใหญ่ที่เลื่อนช้ากว่าหน้าเล็กน้อย */
function Photo({
  src,
  alt,
  at,
  sizes,
  className = '',
}: Record<'alt' | 'at' | 'sizes', string> & { src: StaticImageData; className?: string }) {
  return (
    <div className={`ph ${className}`}>
      <Image src={src} alt={alt} sizes={sizes} style={{ objectPosition: at }} />
    </div>
  );
}

function Kind({
  image,
  name,
  text,
  price,
  note,
}: {
  image: StaticImageData;
  name: string;
  text: string;
  price?: string;
  note?: string | false;
}) {
  return (
    <Card padding="none" className="overflow-hidden">
      <Image
        src={image}
        alt=""
        sizes="(max-width: 640px) 100vw, 50vw"
        className="aspect-video w-full object-cover"
      />
      <div className="grid gap-stack-xs p-inset-lg">
        <h3 className="text-heading-md">{name}</h3>
        <p className="text-text-secondary">{text}</p>
        {price && <p className="pt-inset-sm text-heading-lg">{price}</p>}
        {note && <p className="text-body-sm text-text-secondary">{note}</p>}
      </div>
    </Card>
  );
}

function Kinds({ prices }: { prices: PublicSite['prices'] | null }) {
  return (
    <div className="grid gap-stack-lg sm:grid-cols-2">
      <Kind
        image={cabin}
        name="บ้านพัก"
        text="บ้านยกพื้นติดลำธาร นอนได้ 2 คน"
        price={prices ? `${baht(prices.cabinPrice)} ต่อคืน` : undefined}
        note={
          !!prices &&
          prices.extraBedPrice !== null &&
          `เพิ่มเตียงเสริมเตียงละ ${baht(prices.extraBedPrice)} ต่อคืน`
        }
      />
      <Kind
        image={yard}
        name="ลานกางเต็นท์"
        text="บนลานกรวดริมน้ำ ใต้ร่มปาล์ม"
        price={prices ? `คนละ ${baht(prices.campPrice)} ต่อคืน` : undefined}
        note={
          !!prices &&
          prices.campPeakMinimum > prices.campPrice &&
          `ถ้ากางเต็นท์อย่างเดียว คืนศุกร์ เสาร์ และวันหยุดเริ่มที่ ${baht(prices.campPeakMinimum)} ต่อคืน`
        }
      />
    </div>
  );
}

function Contact({ site }: { site: Site }) {
  const { prices, policy } = site;
  const chats = [
    { href: site.line, label: 'ทัก LINE' },
    { href: site.facebook, label: 'ทัก Facebook' },
  ].filter(({ href }) => href);
  return (
    <div className="grid content-start gap-stack-lg">
      <SectionCard
        title="โทรหรือทักมาจอง"
        titleAs="h3"
        description="ดูคืนที่ว่างในปฏิทิน แล้วบอกวันกับจำนวนคน เราจะกันวันและแจ้งยอดมัดจำให้"
      >
        <div className="grid gap-stack-sm">
          {phonesOf(site.phone).map((p) => (
            <Button key={p.href} asChild size="lg" fullWidth>
              <a href={p.href}>
                <PhoneIcon size="sm" />
                โทร {p.label}
              </a>
            </Button>
          ))}
          {chats.map(({ href, label }) => (
            <Button key={label} asChild variant="secondary" size="lg" fullWidth>
              <a href={href} target="_blank" rel="noreferrer">
                <MessageCircleIcon size="sm" />
                {label}
              </a>
            </Button>
          ))}
        </div>
      </SectionCard>
      {prices && policy && (
        <SectionCard title="มัดจำและยกเลิก" titleAs="h3">
          <ul className="grid list-disc gap-stack-sm ps-inset-md text-body-sm text-text-secondary">
            <li>
              มัดจำ {baht(prices.depositAmount)} ต่อการจอง (ถ้ายอดรวมน้อยกว่านี้ จ่ายเท่ายอดรวม)
              ที่เหลือจ่ายวันเข้าพัก
            </li>
            <li>ยกเลิกก่อนเข้าพัก {policy.fullRefundDays} วันขึ้นไป คืนมัดจำเต็ม</li>
            <li>
              น้อยกว่า {policy.fullRefundDays} วัน ไม่คืนมัดจำ แต่เลื่อนได้ 1 ครั้งภายใน{' '}
              {policy.moveWithinMonths} เดือน
            </li>
            <li>ยกเลิกในวันเข้าพักหรือไม่มา ไม่คืนมัดจำ</li>
            <li>ถ้าน้ำหลากหรือทางเราต้องปิด คืนมัดจำเต็ม</li>
          </ul>
        </SectionCard>
      )}
    </div>
  );
}

/** มือถือกดโทรหรือดูวันว่างได้จากทุกช่วงของหน้า */
function CallBar({ phone }: { phone: string }) {
  const [first] = phonesOf(phone);
  return (
    <div className="bar band grid grid-flow-col auto-cols-fr gap-inline-sm lg:hidden">
      {first && (
        <Button asChild size="lg">
          <a href={first.href} aria-label={`โทรจอง ${first.label}`}>
            <PhoneIcon size="sm" />
            โทรจอง
          </a>
        </Button>
      )}
      <Button asChild variant="secondary" size="lg">
        <a href="#dates">ดูวันว่าง</a>
      </Button>
    </div>
  );
}

const NEARBY = [
  ['น้ำตกหินลาด', 'อยู่ย่านเดียวกับที่พัก'],
  ['ภูตาจอ', 'จุดชมทะเลหมอกและพระอาทิตย์'],
  ['บ่อน้ำพุร้อนรมณีย์', 'บ่อน้ำร้อนธรรมชาติ ต.รมณีย์'],
  ['น้ำพุร้อนคลองปลายพู่', 'มีทั้งน้ำร้อนและน้ำเย็น ต.ท่านา'],
];
const PACK = [
  ['ของสดและน้ำดื่ม', 'แถวนี้ร้านค้าน้อย'],
  ['รองเท้ากันลื่น', 'หินริมน้ำเปียกแล้วลื่น'],
  ['เสื้อผ้าสำรอง', 'เผื่อเล่นน้ำและฝน'],
  ['ไฟฉายกับยากันยุง', 'สำหรับตอนค่ำ'],
];

function Directions({ map }: { map: string }) {
  return (
    <section className="sect band bg-background-subtle" id="go">
      <div className="grid gap-stack-lg md:grid-cols-2 lg:grid-cols-3">
        <div className="grid content-start justify-items-start gap-stack-md md:max-lg:col-span-2">
          <h2 className={H2}>มายังไง</h2>
          <p className="text-text-secondary">อยู่บริเวณน้ำตกหินลาด ต.กะปง อ.กะปง จ.พังงา 82170</p>
          {map && (
            <Button asChild variant="secondary">
              <a href={map} target="_blank" rel="noreferrer">
                เปิดใน Google Maps
                <ExternalLinkIcon size="sm" />
              </a>
            </Button>
          )}
        </div>
        {[
          { title: 'ใกล้ ๆ กันในกะปง', rows: NEARBY },
          { title: 'ควรเตรียมมา', rows: PACK },
        ].map(({ title, rows }) => (
          <SectionCard key={title} title={title} titleAs="h3">
            <List className="-mx-inline-md">
              {rows.map(([name, text]) => (
                <ListItem key={name} title={name} description={text} />
              ))}
            </List>
          </SectionCard>
        ))}
      </div>
    </section>
  );
}

const FACTS = [
  ['ในห้อง', 'เตียงใหญ่ ทีวี หน้าต่างบานเลื่อน'],
  ['นอกห้อง', 'ระเบียงหน้า ระเบียงริมน้ำ สนามหญ้า'],
  ['พักได้กี่คน', '2 คน เพิ่มเตียงเสริมสำหรับเด็กเล็กได้'],
];

export default async function HomePage() {
  const today = todayInThailand();
  const month = monthOf(today);
  const [loaded, calendar] = await Promise.all([
    loadSite(),
    loadCalendar(month, monthEnd(addMonths(month, 1))),
  ]);
  const site: Site = loaded ?? FALLBACK;
  return (
    <>
      <SiteNav />
      <Hero>
        <h1>{site.headline || 'เรือนเข็มน้ำ'}</h1>
        {site.headline === DEFAULT_SETTINGS.siteHeadline && (
          <p lang="en" className="text-body-lg">
            Sleep beside the stream
          </p>
        )}
        <p>กะปง พังงา</p>
      </Hero>
      <main>
        <section className="sect band grid gap-stack-lg">
          {site.intro && (
            <p className={`${H2} whitespace-pre-line max-md:whitespace-normal`}>{site.intro}</p>
          )}
          <p className="text-body-lg text-text-secondary">รับคืนละกลุ่มเดียว ไม่มีแขกกลุ่มอื่นพักปนด้วย</p>
        </section>
        <section className="band grid items-center gap-stack-xl lg:grid-cols-2">
          <Photo
            className="tall rounded-container-lg"
            src={rock}
            alt="นั่งบนหินก้อนใหญ่ มองลำธารไหลไปทางป่า"
            at="50% 70%"
            sizes="(max-width: 1024px) 100vw, 50vw"
          />
          <div className="grid gap-stack-md">
            <h2 className={H2}>ลำธารหน้าบ้าน</h2>
            <p className="max-w-prose text-body-lg text-text-secondary">
              น้ำไหลผ่านโขดหิน เลาะแนวไผ่กับสวนปาล์ม เดินจากบ้านไปตามทางหินไม่กี่ก้าวก็ถึงก้อนหินที่นั่งแช่เท้าได้
            </p>
          </div>
        </section>
        <section className="sect grid gap-stack-xl" id="stay">
          <div className="band grid gap-stack-md">
            <h2 className={H2}>บ้านหลังเดียวริมน้ำ</h2>
            <p className="text-body-lg text-text-secondary">
              หน้าบ้านเป็นสวน หลังบ้านเป็นลำธาร ระเบียงมีหลังคา ฝนตกก็ยังนั่งฟังน้ำได้
            </p>
          </div>
          <Gallery uploaded={site.photos} />
          <dl className="band grid gap-stack-lg md:grid-cols-3">
            {FACTS.map(([name, text]) => (
              <div key={name} className="border-t border-border-default pt-inset-md">
                <dt className="text-body-sm text-text-secondary">{name}</dt>
                <dd className="text-label-lg">{text}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="camp" data-brand="default" data-theme="dark">
          <Photo
            src={yard}
            alt="ลานกรวดกว้างใต้ต้นปาล์ม ริมลำธาร"
            at="50% 45%"
            sizes="max(100vw, 140vh)"
          />
          <div className="over grid gap-stack-sm">
            <h2 className={H2}>หรือจะกางเต็นท์ข้างน้ำ</h2>
            <p className="text-body-lg">ลานกรวดกว้าง พื้นเรียบ มีร่มปาล์ม จอดรถแล้วตั้งแคมป์ข้างรถได้เลย</p>
          </div>
        </section>
        <section className="sect band grid gap-stack-xl" id="book">
          <div className="grid gap-stack-md">
            <h2 className={H2}>วันว่างและราคา</h2>
            <p className="max-w-prose text-body-lg text-text-secondary">
              รับคืนละกลุ่มเดียว จองแล้วไม่มีแขกกลุ่มอื่นพักปนด้วย จะพักบ้าน กางเต็นท์ หรือเอาทั้งสองอย่างก็ได้
            </p>
          </div>
          <Kinds prices={site.prices} />
          <div
            className="grid scroll-mt-inset-md items-start gap-stack-lg lg:grid-cols-[2fr_1fr]"
            id="dates"
          >
            <Availability today={today} initial={calendar} />
            <Contact site={site} />
          </div>
        </section>
        <Tour />
        <section className="sect band grid items-center gap-stack-xl lg:grid-cols-2">
          <div className="grid gap-stack-md">
            <h2 className={H2}>ทำกินด้วยกันที่ศาลา</h2>
            <p className="max-w-prose text-body-lg text-text-secondary">
              ซื้อของสดมา แล้วมานั่งล้อมวงกันที่ศาลาครัวกลาง โต๊ะไม้กับที่นั่งไม้ตั้งอยู่ใต้หลังคาโปร่ง ห่างน้ำแค่ไม่กี่ก้าว
            </p>
          </div>
          <Photo
            className="aspect-[4/3] rounded-container-lg"
            src={kitchen}
            alt="ศาลาครัวกลางหลังคาโปร่ง ใต้ต้นปาล์ม"
            at="40% 40%"
            sizes="(max-width: 1024px) 100vw, 50vw"
          />
        </section>
        <Directions map={site.map} />
      </main>
      <footer className="band end flex flex-wrap items-center justify-between gap-stack-md border-t border-border-subtle">
        <p className="text-heading-sm">เรือนเข็มน้ำ</p>
        <div className="flex flex-wrap gap-x-inline-lg">
          {[
            ...phonesOf(site.phone).map((p) => ({ href: p.href, label: `โทร ${p.label}` })),
            { href: site.facebook, label: 'Facebook' },
            { href: site.tiktok, label: 'TikTok' },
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
      </footer>
      <CallBar phone={site.phone} />
    </>
  );
}
