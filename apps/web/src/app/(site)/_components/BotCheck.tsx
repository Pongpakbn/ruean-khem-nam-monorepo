'use client';

import Script from 'next/script';
import { useCallback, useEffect, useRef, useState } from 'react';

interface Turnstile {
  render: (
    box: HTMLElement,
    o: { sitekey: string; language: string; callback: (answer: string) => void } & Record<
      'expired-callback' | 'error-callback',
      () => void
    >,
  ) => string;
  remove: (id: string) => void;
}
const turnstile = () => (window as { turnstile?: Turnstile }).turnstile;

/** ช่องตรวจว่าไม่ใช่บอตของ Cloudflare คำตอบใช้ได้ครั้งเดียว จะเอาใหม่ให้เปลี่ยน key */
export function BotCheck({
  siteKey,
  onAnswer,
}: {
  siteKey: string;
  onAnswer: (answer: string | undefined) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const clear = useCallback(() => onAnswer(undefined), [onAnswer]);
  useEffect(() => {
    const api = turnstile();
    if (!ready || !api || !box.current) return;
    const id = api.render(box.current, {
      sitekey: siteKey,
      language: 'th',
      callback: onAnswer,
      'expired-callback': clear,
      'error-callback': clear,
    });
    return () => {
      api.remove(id);
      clear();
    };
  }, [ready, siteKey, onAnswer, clear]);
  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        onReady={() => setReady(true)}
      />
      <div ref={box} />
    </>
  );
}
