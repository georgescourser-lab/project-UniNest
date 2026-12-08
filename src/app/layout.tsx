import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import SiteNav from "@/components/SiteNav";
import { AuthProvider } from "@/context/AuthContext";
import { getSessionContext } from "@/lib/access";
import LiveDataSync from "@/components/LiveDataSync";
import Motion from "@/components/Motion";
import Logo from "@/components/Logo";
import { ArrowUpRight } from "@/components/Icons";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  axes: ["opsz"],
  display: "swap",
});
const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

// Ensure the root layout shell is never statically cached by the Next.js
// full-route cache — every child page that opts into dynamic rendering needs
// the layout to be treated as dynamic too.
export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "UniNest | Student House Hunting",
  description: "Find the perfect student accommodation near your campus. Browse bedsitters, apartments, and houses with UniNest.",
  icons: {
    icon: [
      { url: '/favicon.ico' },
      { url: '/images/icon.svg', type: 'image/svg+xml' },
      { url: '/images/icon.png', type: 'image/png' }
    ],
    apple: '/images/icon.png',
  },
};

export const viewport: Viewport = {
  themeColor: "#faf7f0",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { user: sessionUser, isAgent, isSuperAdmin, role } = await getSessionContext();
  const initialUser = sessionUser
    ? {
        id: sessionUser.id,
        email: sessionUser.email,
        name: sessionUser.name,
        role,
        isVerifiedAgent: isAgent,
        isSuperAdmin,
        user_metadata: { full_name: sessionUser.name, display_name: sessionUser.name },
      }
    : null;
  return (
    <html lang="en" className={`${bricolage.variable} ${geist.variable} ${geistMono.variable}`}>
      <body>
        <a href="#main" className="skip-link">Skip to content</a>
        <AuthProvider initialUser={initialUser}>
          <SiteNav />
          <LiveDataSync />
          <Motion />

          <main id="main">
            {children}
          </main>
        </AuthProvider>

        <footer className="footer">
          <div className="container">
            <div className="footer-top">
              <div className="footer-brand">
                <Logo />
                <p>Making student housing and campus living simple, safe, and stress-free across Kenya. Every viewing accompanied, every deal tracked.</p>
                <div style={{ marginTop: '1.75rem' }}>
                  <Link href="/search" className="btn btn-accent" data-magnetic>
                    Find a house <ArrowUpRight size={16} />
                  </Link>
                </div>
              </div>
              <div>
                <h4>Explore</h4>
                <ul className="footer-links">
                  <li><Link href="/search">All Properties</Link></li>
                  <li><Link href="/agents">Verified Agents</Link></li>
                  <li><a href="/marketplace.html">Student Marketplace</a></li>
                  <li><Link href="/sold">Sold Houses &amp; Items</Link></li>
                  <li><a href="/marketplace.html#sell">Sell Dorm Items</a></li>
                </ul>
              </div>
              <div>
                <h4>Services</h4>
                <ul className="footer-links">
                  <li><a href="/marketplace.html#track">Track Deal Status</a></li>
                  <li><Link href="/agent">Agent Workspace</Link></li>
                  <li><Link href="/#faq">Safety Guidelines</Link></li>
                  <li><Link href="/favorites">Saved Homes</Link></li>
                </ul>
              </div>
              <div>
                <h4>Watch &amp; Follow</h4>
                <ul className="footer-links">
                  <li>
                    <a href="https://www.tiktok.com/@uninest.ke" target="_blank" rel="noopener noreferrer">
                      TikTok Video Tours <span className="footer-social-badge">WATCH</span>
                    </a>
                  </li>
                  <li>
                    <a href="https://www.instagram.com/uninest.ke?psln=MWNuZTA1Zm5wY21jZg==" target="_blank" rel="noopener noreferrer">
                      Instagram Reels <span className="footer-social-badge">VIEW</span>
                    </a>
                  </li>
                  <li><Link href="/mediation-code">Agent Mediation Code</Link></li>
                </ul>
              </div>
            </div>
          </div>

          <div className="container" aria-hidden>
            <span className="footer-wordmark">Uni<span className="fill">Nest</span></span>
          </div>

          <div className="footer-bottom">
            <div className="container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
              <div>&copy; 2026 UniNest&trade; · Built for Kenyan campuses</div>
              <div className="footer-bottom-center">
                <Link href="/terms">Terms of Service</Link>
                <Link href="/privacy">Privacy Policy (Contact Shield)</Link>
              </div>
              <div className="footer-social-icons">
                <a href="https://www.instagram.com/uninest.ke?psln=MWNuZTA1Zm5wY21jZg==" target="_blank" rel="noopener noreferrer" className="footer-social-icon" aria-label="Instagram">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect width="20" height="20" x="2" y="2" rx="5" ry="5"></rect>
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
                    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5"></line>
                  </svg>
                </a>
                <a href="https://www.tiktok.com/@uninest.ke" target="_blank" rel="noopener noreferrer" className="footer-social-icon" aria-label="TikTok">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.89 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.52a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3 15.67 6.34 6.34 0 0 0 9.34 22a6.34 6.34 0 0 0 6.34-6.33V9.05c1.26.86 2.76 1.36 4.38 1.41V7.02c-.16 0-.32-.01-.47-.03v-.3z"/>
                  </svg>
                </a>
              </div>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
