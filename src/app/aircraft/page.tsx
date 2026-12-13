import Link from 'next/link';
import { COLLECTIONS } from '@/lib/collections';

export const metadata = { title: 'Labs - Aircraft' };

export default function AircraftPage() {
  const c = COLLECTIONS.find((x) => x.slug === 'aircraft')!;
  return (
    <div>
      <h1 style={{ fontSize: '24px', fontWeight: 600, marginBottom: '8px' }}>{c.name}</h1>
      <p style={{ fontSize: '14px', color: 'rgba(44,44,44,0.7)', marginBottom: '32px', maxWidth: '640px' }}>{c.summary}</p>
      <div style={{ display: 'grid', gap: '16px', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
        {c.designs.map((d) => (
          <Link
            key={d.slug}
            href={d.href}
            style={{ display: 'block', padding: '24px', border: '1px solid rgba(44,44,44,0.15)', borderRadius: '8px', background: '#fff' }}
          >
            <div style={{ fontSize: '12px', color: '#4a9b4e', fontWeight: 600, marginBottom: '8px' }}>{d.status}</div>
            <div style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>{d.name}</div>
            <div style={{ fontSize: '14px', color: 'rgba(44,44,44,0.7)', lineHeight: 1.5 }}>{d.summary}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
