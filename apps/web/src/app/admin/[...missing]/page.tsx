import Link from 'next/link';

export default function MissingPage() {
  return (
    <main>
      <h1>ไม่พบหน้านี้</h1>
      <Link href="/admin">กลับไปหน้าวันนี้</Link>
    </main>
  );
}
