import type { StaticImageData } from 'next/image';
import bed from '../_img/bed.webp';
import cabin from '../_img/cabin.webp';
import front from '../_img/front.webp';
import kitchen from '../_img/kitchen.webp';
import lawn from '../_img/lawn.webp';
import path from '../_img/path.webp';
import rapids from '../_img/rapids.webp';
import rock from '../_img/rock.webp';
import terrace from '../_img/terrace.webp';
import yard from '../_img/yard.webp';

export type ZoneId = 'cabin' | 'terrace' | 'yard' | 'kitchen' | 'path';
/** ปุ่มบนภาพ พาไปโซนอื่น ตำแหน่งเป็น % ของภาพ */
export type Spot = [zone: ZoneId, x: number, y: number];
export interface ZonePhoto {
  image: StaticImageData;
  alt: string;
  spots: Spot[];
}
export interface Zone {
  id: ZoneId;
  name: string;
  /** ตำแหน่งบนภาพมุมสูง เป็น % */
  pin: [x: number, y: number];
  text: string;
  photos: [ZonePhoto, ...ZonePhoto[]];
}

export const ZONES: Zone[] = [
  {
    id: 'cabin',
    name: 'บ้านพักและสนามหญ้า',
    pin: [25, 15],
    text: 'บ้านยกพื้นหลังคาส้ม มีสนามหญ้าข้างบ้าน เดินไม่กี่ก้าวก็ถึงน้ำ',
    photos: [
      {
        image: cabin,
        alt: 'บ้านพักยกพื้นผนังไม้สีส้มบนสนามหญ้า',
        spots: [
          ['terrace', 27, 44],
          ['path', 21, 60],
        ],
      },
      { image: front, alt: 'ด้านหน้าบ้านพัก มีบันไดและระเบียงหน้า', spots: [] },
      { image: bed, alt: 'ห้องนอนมีหน้าต่างมองเห็นสวนปาล์ม', spots: [] },
    ],
  },
  {
    id: 'terrace',
    name: 'ระเบียงริมน้ำ',
    pin: [10, 39],
    text: 'หลังบ้านเป็นระเบียงมีหลังคา มีโต๊ะ เก้าอี้ และเคาน์เตอร์ยาวหันหาลำธาร',
    photos: [
      {
        image: terrace,
        alt: 'ระเบียงมีหลังคา มองเห็นลำธารใกล้ ๆ',
        spots: [
          ['yard', 17, 34],
          ['path', 59, 60],
        ],
      },
      {
        image: lawn,
        alt: 'ระเบียงบ้านพักกับไฟราวริมลำธาร',
        spots: [
          ['kitchen', 16, 40],
          ['cabin', 40, 78],
        ],
      },
    ],
  },
  {
    id: 'yard',
    name: 'ลานกรวดริมน้ำ',
    pin: [72, 25],
    text: 'ลานกว้างใต้ร่มปาล์ม จอดรถและกางเต็นท์ได้ ม้านั่งหันหน้าหาน้ำ',
    photos: [{ image: yard, alt: 'ลานกรวดกว้างริมลำธารใต้ต้นปาล์ม', spots: [['path', 67, 54]] }],
  },
  {
    id: 'kitchen',
    name: 'ศาลาครัวกลาง',
    pin: [95, 10],
    text: 'ศาลาโปร่งมีโต๊ะและที่นั่งไม้ อยู่ติดลาน ทำกินและนั่งล้อมวงกันได้ (อยู่เลยขอบภาพมุมสูงไปทางขวา)',
    photos: [
      {
        image: kitchen,
        alt: 'ศาลาครัวกลางใต้ต้นปาล์ม ข้างลานกรวด',
        spots: [
          ['yard', 62, 68],
          ['path', 83, 62],
        ],
      },
    ],
  },
  {
    id: 'path',
    name: 'ทางเดินหินและโขดหิน',
    pin: [62, 57],
    text: 'ทางเดินเรียงหินมนเลียบน้ำ มีหินก้อนใหญ่ให้ออกไปนั่งกลางลำธาร',
    photos: [
      {
        image: path,
        alt: 'ทางเดินหินเลียบลำธาร',
        spots: [
          ['cabin', 61, 40],
          ['yard', 80, 47],
        ],
      },
      { image: rapids, alt: 'ลำธารไหลผ่านโขดหิน', spots: [] },
      { image: rock, alt: 'มองลำธารจากบนหินก้อนใหญ่', spots: [] },
    ],
  },
];
