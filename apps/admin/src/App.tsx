import { useEffect, useState } from 'react';

export function App() {
  const [status, setStatus] = useState('กำลังเชื่อมต่อระบบ');
  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? (r.json() as Promise<{ today: string }>) : Promise.reject(r.status)))
      .then((d) => setStatus(`เชื่อมต่อระบบแล้ว วันที่ ${d.today}`))
      .catch(() => setStatus('เชื่อมต่อระบบไม่ได้'));
  }, []);
  return (
    <main>
      <h1>หลังบ้านเรือนเข็มน้ำ</h1>
      <p>{status}</p>
    </main>
  );
}
