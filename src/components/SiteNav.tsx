import NavLinks from './NavLinks';
import { getSessionContext } from '@/lib/access';
import MobileMenuCloser from './MobileMenuCloser';
import SiteNavClient from './SiteNavClient';
import Logo from './Logo';

export default async function SiteNav() {
  const { user: sessionUser, isAgent, isSuperAdmin } = await getSessionContext();

  return (
    <nav className="navbar" aria-label="Main">
      <MobileMenuCloser />
      <div className="container nav-container">
        <input id="site-nav-toggle" className="nav-toggle" type="checkbox" tabIndex={-1} aria-hidden />
        <Logo />
        <button
          type="button"
          className="mobile-menu-btn"
          aria-label="Toggle menu"
          aria-controls="site-navigation"
          aria-expanded="false"
        >
          <span className="bar" />
          <span className="bar" />
        </button>
        <div id="site-navigation" className="nav-menu">
          <NavLinks isLoggedIn={!!sessionUser} isAdmin={isAgent} />
          <SiteNavClient
            serverUser={
              sessionUser
                ? {
                    id: sessionUser.id,
                    email: sessionUser.email,
                    name: sessionUser.name,
                  }
                : null
            }
            serverIsVerifiedAgent={isAgent}
            serverIsSuperAdmin={isSuperAdmin}
          />
        </div>
      </div>
    </nav>
  );
}
