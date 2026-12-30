import {
  addMonths,
  baht,
  DEFAULT_SETTINGS,
  type PublicSite,
  todayInThailand,
  WEB_MAX_NIGHTS,
} from '@rkn/shared';
import { Button, SectionCard } from '@rkn/ui';
import { ExternalLinkIcon, MessageCircleIcon, PhoneIcon } from '@rkn/ui/icons';
import type { Metadata } from 'next';
import Image, { type StaticImageData } from 'next/image';
import { Booking } from './_components/Booking';
import { Gallery } from './_components/Gallery';
import { HashHistory } from './_components/HashHistory';
import { Hero } from './_components/Hero';
import { PendingBooking } from './_components/PendingBooking';
import { Phones } from './_components/Phones';
import { Reveal } from './_components/Reveal';
import { SiteFooter } from './_components/SiteFooter';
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

const PLACE = 'ที่พักริมลำธาร กะปง พังงา';
/** แผนที่ฝังในหน้าแรก ลิงก์แผนที่ในหน้าตั้งค่าใช้ฝังไม่ได้ จึงค้นด้วยชื่อที่พักเอง */
const MAP_EMBED = `https://www.google.com/maps?q=${encodeURIComponent('เรือนเข็มน้ำ กะปง พังงา')}&z=13&hl=th&output=embed`;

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
  webBooking: null,
};
type Site = PublicSite | typeof FALLBACK;

export async function generateMetadata(): Promise<Metadata> {
  const { headline, webBooking } = (await loadSite()) ?? FALLBACK;
  const how = webBooking ? 'ดูวันว่างและจองได้เลย' : 'ดูวันว่างแล้วโทรหรือทักมาจอง';
  const description = [headline, `${PLACE} ${how}`].filter(Boolean).join(' ');
  return {
    title: `เรือนเข็มน้ำ ${PLACE}`,
    description,
    openGraph: { title: 'เรือนเข็มน้ำ', description, locale: 'th_TH', type: 'website' },
  };
}

/** ตราลายเส้นลำธารบาง ๆ สำหรับคั่นจังหวะให้สายตาพัก */
function StreamMark() {
  return (
    <svg
      className="wabi-mark"
      width="56"
      height="18"
      viewBox="0 0 56 18"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M2 5.5C11 2 19 9 28 5.5C37 2 45 9 54 5.5"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <path
        d="M8 12.5C15.5 9.5 21.5 15.5 28 12.5C34.5 9.5 40.5 15.5 48 12.5"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.55"
      />
    </svg>
  );
}

/** ป้ายลำดับช่วงแบบบรรณาธิการ */
function Eyebrow({ num, label }: { num: string; label: string }) {
  return (
    <p className="wabi-eyebrow">
      <span className="wabi-num">{num}</span>
      <span lang="en">{label}</span>
    </p>
  );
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
  tag,
  name,
  text,
  price,
  note,
}: {
  image: StaticImageData;
  tag: string;
  name: string;
  text: string;
  price?: string;
  note?: string | false;
}) {
  return (
    <article className="kind-card grid content-start">
      <div className="kind-media">
        <Image
          src={image}
          alt=""
          sizes="(max-width: 640px) 100vw, 50vw"
          className="aspect-[16/10] w-full object-cover"
        />
      </div>
      <div className="grid gap-stack-sm p-inset-lg">
        <span className="wabi-en text-body-sm text-text-muted" lang="en">
          {tag}
        </span>
        <h3 className="wabi-title-sm">{name}</h3>
        <p className="text-text-secondary">{text}</p>
        {price && (
          <p className="wabi-hairline mt-stack-xs pt-inset-md kind-price tabular-nums">{price}</p>
        )}
        {note && <p className="text-body-sm text-text-secondary">{note}</p>}
      </div>
    </article>
  );
}

function Kinds({ prices }: { prices: PublicSite['prices'] | null }) {
  return (
    <div className="grid gap-stack-lg sm:grid-cols-2">
      {!!prices && prices.commonFee > 0 && (
        <p className="text-body-sm text-text-secondary sm:col-span-2">
          ทุกการจองมีค่าส่วนกลางคืนละ {baht(prices.commonFee)} ต่อกลุ่ม สำหรับใช้ศาลาครัวกลาง
        </p>
      )}
      <Kind
        image={cabin}
        tag="Private Riverside Cabin"
        name="บ้านพัก"
        text="บ้านยกพื้นติดลำธาร นอนได้ 2 คน มีระเบียงรับลมทั้งหน้าและหลัง"
        price={prices ? `${baht(prices.cabinPrice)} ต่อคืน` : undefined}
        note={
          !!prices &&
          prices.extraBedPrice !== null &&
          `เพิ่มเตียงเสริมเตียงละ ${baht(prices.extraBedPrice)} ต่อคืน`
        }
      />
      <Kind
        image={yard}
        tag="Palm Grove Campsite"
        name="ลานกางเต็นท์"
        text="ลานกรวดกว้างริมน้ำ ใต้ร่มปาล์ม จอดรถแล้วกางเต็นท์ข้างรถได้เลย"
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
  const { prices, policy, webBooking } = site;
  const chats = [
    { href: site.line, label: 'ทัก LINE' },
    { href: site.facebook, label: 'ทัก Facebook' },
  ].filter(({ href }) => href);
  return (
    <>
      <SectionCard
        title={webBooking ? 'หรือโทรหาเรา' : 'โทรหรือทักมาจอง'}
        titleAs="h3"
        description={
          webBooking
            ? `เข้าพักวันนี้ พักเกิน ${WEB_MAX_NIGHTS} คืน หรืออยากถามก่อนจอง`
            : 'ดูคืนที่ว่างในปฏิทิน แล้วบอกวันกับจำนวนคน เราจะกันวันและแจ้งยอดมัดจำให้'
        }
      >
        <div className="grid gap-stack-sm">
          <Phones phone={site.phone} secondary={!!webBooking} />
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
    </>
  );
}

/** มือถือกดโทรหรือดูวันว่างได้จากทุกช่วงของหน้า */
function CallBar({ phone, webOpen }: { phone: string; webOpen: boolean }) {
  const [first] = phonesOf(phone);
  return (
    <div className="bar band grid grid-flow-col auto-cols-fr gap-inline-sm lg:hidden">
      {first && (
        <Button asChild size="lg" variant={webOpen ? 'secondary' : 'primary'}>
          <a href={first.href} aria-label={`โทรจอง ${first.label}`}>
            <PhoneIcon size="sm" />
            โทรจอง
          </a>
        </Button>
      )}
      <Button asChild variant={webOpen ? 'primary' : 'secondary'} size="lg">
        <a href="#dates">{webOpen ? 'เลือกวันจอง' : 'ดูวันว่าง'}</a>
      </Button>
    </div>
  );
}

const PILLARS = [
  ['01', 'คืนละหนึ่งกลุ่ม', 'ไม่มีแขกกลุ่มอื่นพักปนด้วย พื้นที่ริมธารทั้งหมดเป็นของคุณ'],
  ['02', 'เสียงน้ำตลอดวัน', 'ลำธารไหลผ่านโขดหินและแนวไผ่หน้าระเบียงทั้งเช้าและค่ำ'],
  ['03', 'เรียบง่ายและเป็นกันเอง', 'พักบ้านยกพื้น กางเต็นท์ใต้ร่มปาล์ม และทำกินกันเองที่ศาลา'],
];

const FACTS = [
  ['ในห้อง', 'เตียงใหญ่ ทีวี หน้าต่างบานเลื่อนรับวิวสวนปาล์ม'],
  ['นอกห้อง', 'ระเบียงหน้า ระเบียงริมน้ำมีหลังคา สนามหญ้า'],
  ['พักได้กี่คน', '2 คน เพิ่มเตียงเสริมสำหรับเด็กเล็กได้'],
];

function Directions({ map }: { map: string }) {
  return (
    <section className="sect band wabi-band-mist" id="go">
      <div className="grid gap-stack-xl md:grid-cols-3">
        <Reveal className="grid content-center justify-items-start gap-stack-md">
          <Eyebrow num="07" label="Directions" />
          <h2 className="wabi-title">มายังไง</h2>
          <p className="text-text-secondary">อยู่บริเวณน้ำตกหินลาด ต.กะปง อ.กะปง จ.พังงา 82170</p>
          {map && (
            <Button asChild variant="secondary">
              <a href={map} target="_blank" rel="noreferrer">
                เปิดใน Google Maps
                <ExternalLinkIcon size="sm" />
              </a>
            </Button>
          )}
        </Reveal>
        <Reveal className="md:col-span-2" delay={90}>
          <iframe
            title="แผนที่บริเวณที่พัก"
            src={MAP_EMBED}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="aspect-[4/3] w-full rounded-container-md border border-border-subtle md:aspect-[2/1]"
          />
        </Reveal>
      </div>
    </section>
  );
}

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
      <HashHistory />
      <SiteNav />
      <Hero>
        <p className="wabi-eyebrow">
          <span>กะปง · พังงา</span>
          <span aria-hidden="true">/</span>
          <span>รับคืนละกลุ่มเดียว</span>
        </p>
        <h1>{site.headline || 'เรือนเข็มน้ำ'}</h1>
        {site.headline === DEFAULT_SETTINGS.siteHeadline && (
          <p lang="en" className="hero-subtitle">
            Sleep beside the stream
          </p>
        )}
        {site.prices && (
          <p className="text-body-md">
            บ้านพักคืนละ {baht(site.prices.cabinPrice)} · กางเต็นท์คนละ {baht(site.prices.campPrice)}
            {site.prices.commonFee > 0 && ` · ค่าส่วนกลางคืนละ ${baht(site.prices.commonFee)}`}
          </p>
        )}
      </Hero>

      <main>
        {/* ช่วงเปิดบทนำแบบมีพื้นที่ว่าง (Ma) ให้จังหวะการอ่านช้าลง */}
        <section className="wabi-intro band grid gap-stack-xl" id="intro">
          <PendingBooking />
          <Reveal className="grid justify-items-start gap-stack-lg">
            <StreamMark />
            {site.intro && (
              <p className="wabi-poetic max-w-prose whitespace-pre-line max-md:whitespace-normal">
                {site.intro}
              </p>
            )}
            <p className="max-w-prose text-body-lg text-text-secondary">
              รับคืนละกลุ่มเดียว ไม่มีแขกกลุ่มอื่นพักปนด้วย ปล่อยเวลาให้ไหลช้าไปพร้อมเสียงลำธาร
            </p>
          </Reveal>
          <Reveal delay={120}>
            <dl className="wabi-pillars">
              {PILLARS.map(([num, title, text]) => (
                <div key={num} className="grid content-start gap-stack-xs">
                  <span className="wabi-pillar-num" aria-hidden="true">
                    {num}
                  </span>
                  <dt className="text-heading-sm">{title}</dt>
                  <dd className="text-body-sm text-text-secondary">{text}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </section>

        {/* 01 — ลำธารหน้าบ้าน */}
        <section className="band grid items-center gap-stack-xl pb-layout-section lg:grid-cols-[7fr_5fr] lg:gap-inset-xl">
          <Reveal mode="shutter">
            <figure className="grid gap-stack-sm">
              <Photo
                className="tall rounded-container-md"
                src={rock}
                alt="นั่งบนหินก้อนใหญ่ มองลำธารไหลไปทางป่า"
                at="50% 70%"
                sizes="(max-width: 1024px) 100vw, 58vw"
              />
              <figcaption className="text-body-sm text-text-muted">
                โขดหินริมธาร — เดินจากบ้านไปไม่กี่ก้าวก็ถึงที่นั่งแช่เท้า
              </figcaption>
            </figure>
          </Reveal>
          <Reveal delay={120} className="grid gap-stack-md lg:ps-inset-lg">
            <Eyebrow num="01" label="The Stream" />
            <h2 className="wabi-title">ลำธารหน้าบ้าน</h2>
            <p className="max-w-prose text-body-lg text-text-secondary">
              น้ำไหลผ่านโขดหิน เลาะแนวไผ่กับสวนปาล์ม เดินจากบ้านไปตามทางหินไม่กี่ก้าวก็ถึงก้อนหินที่นั่งแช่เท้าได้
            </p>
            <p className="wabi-hairline pt-inset-md text-body-sm text-text-muted">
              ลำธารต้นน้ำกะปง น้ำใสไหลผ่านหน้าระเบียงตลอดทั้งวันทั้งคืน
            </p>
          </Reveal>
        </section>

        {/* 02 — บ้านพักริมน้ำ */}
        <section className="sect grid gap-stack-xl" id="stay">
          <Reveal className="band grid gap-stack-md">
            <Eyebrow num="02" label="The Cabin" />
            <h2 className="wabi-title">บ้านหลังเดียวริมน้ำ</h2>
            <p className="max-w-prose text-body-lg text-text-secondary">
              หน้าบ้านเป็นสวน หลังบ้านเป็นลำธาร ระเบียงมีหลังคา ฝนตกก็ยังนั่งฟังน้ำได้
            </p>
          </Reveal>
          <Gallery uploaded={site.photos} />
          <Reveal className="band">
            <dl className="grid gap-stack-lg md:grid-cols-3">
              {FACTS.map(([name, text]) => (
                <div key={name} className="wabi-hairline grid gap-stack-xs pt-inset-md">
                  <dt className="text-body-sm text-text-muted">{name}</dt>
                  <dd className="text-label-lg">{text}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </section>

        {/* 03 — ลานกางเต็นท์เต็มจอ */}
        <section className="camp" data-brand="default" data-theme="dark">
          <Photo
            src={yard}
            alt="ลานกรวดกว้างใต้ต้นปาล์ม ริมลำธาร"
            at="50% 45%"
            sizes="max(100vw, 140vh)"
          />
          <div className="over grid max-w-prose gap-stack-sm">
            <Eyebrow num="03" label="Camping Grounds" />
            <h2 className="wabi-title">หรือจะกางเต็นท์ข้างน้ำ</h2>
            <p className="text-body-lg text-text-secondary">
              ลานกรวดกว้าง พื้นเรียบ มีร่มปาล์ม จอดรถแล้วตั้งแคมป์ข้างรถได้เลย
            </p>
          </div>
        </section>

        {/* 04 — วันว่างและราคา (ระบบจองจริง) */}
        <section className="sect band grid gap-stack-xl" id="book">
          <Reveal className="grid gap-stack-md">
            <Eyebrow num="04" label="Availability" />
            <h2 className="wabi-title">วันว่างและราคา</h2>
            <p className="max-w-prose text-body-lg text-text-secondary">
              รับคืนละกลุ่มเดียว จองแล้วไม่มีแขกกลุ่มอื่นพักปนด้วย จะพักบ้าน กางเต็นท์ หรือเอาทั้งสองอย่างก็ได้
            </p>
          </Reveal>
          <Reveal delay={80}>
            <Kinds prices={site.prices} />
          </Reveal>
          <Booking today={today} calendar={calendar} prices={site.prices} options={site.webBooking}>
            <Contact site={site} />
          </Booking>
        </section>

        {/* 05 — ผังที่พัก */}
        <Tour />

        {/* 06 — ศาลาครัวกลาง */}
        <section className="sect band grid items-center gap-stack-xl lg:grid-cols-[5fr_7fr] lg:gap-inset-xl">
          <Reveal className="grid gap-stack-md lg:pe-inset-lg">
            <Eyebrow num="06" label="The Pavilion" />
            <h2 className="wabi-title">ทำกินด้วยกันที่ศาลา</h2>
            <p className="max-w-prose text-body-lg text-text-secondary">
              ซื้อของสดมา แล้วมานั่งล้อมวงกันที่ศาลาครัวกลาง โต๊ะไม้กับที่นั่งไม้ตั้งอยู่ใต้หลังคาโปร่ง ห่างน้ำแค่ไม่กี่ก้าว
            </p>
            <p className="wabi-hairline pt-inset-md text-body-sm text-text-muted">
              พื้นที่ส่วนกลางใต้ร่มปาล์ม สำหรับนั่งคุย ทำอาหาร และล้อมวงมื้อค่ำของกลุ่มคุณ
            </p>
          </Reveal>
          <Reveal mode="shutter" delay={100}>
            <figure className="grid gap-stack-sm">
              <Photo
                className="aspect-[4/3] rounded-container-md"
                src={kitchen}
                alt="ศาลาครัวกลางหลังคาโปร่ง ใต้ต้นปาล์ม"
                at="40% 40%"
                sizes="(max-width: 1024px) 100vw, 58vw"
              />
              <figcaption className="text-body-sm text-text-muted">
                ศาลาครัวกลางโปร่งโล่ง หันหน้ารับลมลำธาร
              </figcaption>
            </figure>
          </Reveal>
        </section>

        {/* 07 — การเดินทาง */}
        <Directions map={site.map} />
      </main>

      <SiteFooter site={site} />
      <CallBar phone={site.phone} webOpen={!!site.webBooking} />
    </>
  );
}
