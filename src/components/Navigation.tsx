'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function Navigation() {
  const pathname = usePathname();

  const navItems = [
    { href: '/', label: 'Shelf Generator' },
    { href: '/corner', label: 'Corner Shelf Generator' },
    { href: '/aircraft', label: 'Aircraft' },
  ];

  return (
    <header style={{ borderBottom: '1px solid rgba(44, 44, 44, 0.1)' }}>
      <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '0 64px' }}>
        <nav style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: '64px' }}>
          {/* Logo / Site Name */}
          <Link href="/" style={{ fontSize: '20px', fontWeight: 600, letterSpacing: '-0.02em' }}>
            Labs
          </Link>

          {/* Navigation Links */}
          <ul style={{ display: 'flex', alignItems: 'center', gap: '32px', listStyle: 'none' }}>
            {navItems.map((item) => {
              const isActive = item.href === '/' ? pathname === '/' : pathname === item.href || pathname.startsWith(item.href + '/');
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    style={{
                      fontSize: '14px',
                      fontWeight: 500,
                      color: isActive ? '#4a9b4e' : 'rgba(44, 44, 44, 0.6)',
                      transition: 'color 0.2s'
                    }}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}
