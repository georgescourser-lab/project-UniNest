"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function NavLinks({ isLoggedIn = false, isAdmin = false }: { isLoggedIn?: boolean; isAdmin?: boolean }) {
  void isAdmin;
  const pathname = usePathname();
  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return !!pathname?.startsWith(href);
  };
  const cls = (href: string) => (isActive(href) ? 'active' : '');
  const aria = (href: string) => (isActive(href) ? ('page' as const) : undefined);

  return (
    <div className="nav-links">
      <Link href="/" className={cls('/')} aria-current={aria('/')}>Home</Link>
      <Link href="/search" className={cls('/search')} aria-current={aria('/search')}>Properties</Link>
      <Link href="/agents" className={cls('/agents')} aria-current={aria('/agents')}>Agents</Link>
      <a href="/marketplace.html" className={pathname?.startsWith('/marketplace') ? 'active' : ''}>Marketplace</a>
      <Link href="/sold" className={cls('/sold')} aria-current={aria('/sold')}>Sold</Link>
      {isLoggedIn && (
        <Link href="/favorites" className={cls('/favorites')} aria-current={aria('/favorites')}>Saved</Link>
      )}
    </div>
  );
}
