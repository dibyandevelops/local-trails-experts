'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Menu, X } from 'lucide-react';
import LoginModal from '@/components/auth/login-modal';
import RegisterModal from '@/components/auth/register-modal';
import ThemeToggle from '@/components/theme-toggle';
import { useCurrentUser } from '@/hooks/use-current-user';
import type { User } from '@/types';
import DesktopNavbar from './desktop-navbar';
import MobileNavbar from './mobile-navbar';
import NavbarBrand from './navbar-brand';
import {
  MobileNotificationsPanel,
  NotificationIconButton,
} from './notifications-dropdown';
import { navGroups, navItems } from './navbar.config';
import type { NavItem, NotificationsData } from './navbar.types';

type NavbarProps = {
  initialUser?: User | null;
};

export default function Navbar({ initialUser = null }: NavbarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { data: user = null, isLoading: loadingUser } = useCurrentUser(initialUser);
  // Keep the first client render aligned with the auth snapshot used by the
  // server. The React Query cache can contain a newer account after an account
  // switch, which would otherwise change role-filtered nav groups during hydration.
  const [hasHydrated, setHasHydrated] = useState(false);
  useEffect(() => setHasHydrated(true), []);
  const displayUser = hasHydrated ? user : initialUser;
  const displayLoadingUser = hasHydrated ? loadingUser : false;
  const { data: notificationsData } = useQuery<NotificationsData>({
    queryKey: ['me-notifications', user?.id, user?.role],
    queryFn: async () => {
      const response = await fetch('/api/me/notifications', { cache: 'no-store' });
      if (!response.ok) {
        throw new Error('Failed to fetch notifications');
      }
      return response.json();
    },
    enabled: Boolean(user),
    refetchInterval: 30000,
    retry: false,
  });
  const notificationIds = notificationsData?.notifications.map((item) => item.id) || [];
  const updateNotificationsMutation = useMutation({
    mutationFn: async ({
      action,
      notificationIds: ids,
    }: {
      action: 'mark_read' | 'dismiss';
      notificationIds: string[];
    }) => {
      if (ids.length === 0) return { success: true };
      const response = await fetch('/api/me/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, notification_ids: ids }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.error || 'Failed to update notifications');
      return data as { success: boolean };
    },
    onSettled: () => {
      if (!user) return;
      void queryClient.invalidateQueries({ queryKey: ['me-notifications', user.id, user.role] });
    },
  });
  const { data: eventsCount = 0 } = useQuery<number>({
    queryKey: ['navbar-events-count'],
    queryFn: async () => {
      const response = await fetch('/api/events?upcoming=true', { cache: 'no-store' });
      if (!response.ok) return 0;
      const data = await response.json().catch(() => ({}));
      return Array.isArray(data?.events) ? data.events.length : 0;
    },
    refetchInterval: 60000,
    retry: false,
  });
  const { data: builderAccess } = useQuery<{
    organizations?: Array<{ membership_role?: string }>;
  }>({
    queryKey: ['navbar-organization-access', user?.id],
    queryFn: async () => {
      const response = await fetch('/api/organizations/me', { cache: 'no-store' });
      if (!response.ok) return { organizations: [] };
      return response.json();
    },
    enabled: Boolean(user),
    staleTime: 60000,
    retry: false,
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileNotificationsOpen, setMobileNotificationsOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginMessage, setLoginMessage] = useState<string | null>(null);
  const [loginNext, setLoginNext] = useState<string | null>(null);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [registerMessage, setRegisterMessage] = useState<string | null>(null);
  const [registerNext, setRegisterNext] = useState<string | null>(null);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const hoverCloseTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchParamsString = searchParams.toString();

  useEffect(() => {
    setMobileOpen(false);
    setMobileNotificationsOpen(false);
    setOpenGroup(null);
    if (hoverCloseTimeout.current) {
      clearTimeout(hoverCloseTimeout.current);
      hoverCloseTimeout.current = null;
    }
  }, [pathname]);

  useEffect(() => {
    const loginFlag = searchParams.get('login');
    if (loginFlag !== '1' && loginFlag !== 'true') return;

    if (user) {
      // Already authenticated; just strip the flag.
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.delete('login');
        url.searchParams.delete('message');
        url.searchParams.delete('next');
        const nextUrl = `${url.pathname}${url.search ? url.search : ''}${url.hash ? url.hash : ''}`;
        window.history.replaceState(null, '', nextUrl);
      }
      return;
    }

    const errorParam = searchParams.get('error');
    const errorMessage = errorParam ? 'Authentication failed. Please try again.' : null;

    setLoginMessage(searchParams.get('message') || errorMessage);
    setLoginNext(searchParams.get('next'));
    setLoginOpen(true);

    // Strip login-related params so refresh/back doesn't keep reopening the modal.
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('login');
      url.searchParams.delete('message');
      url.searchParams.delete('next');
      const nextUrl = `${url.pathname}${url.search ? url.search : ''}${url.hash ? url.hash : ''}`;
      window.history.replaceState(null, '', nextUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, searchParamsString, user?.id]);

  useEffect(() => {
    const onboarding = searchParams.get('onboarding');
    if (onboarding !== '1') return;
    if (!user) return;
    if (typeof window !== 'undefined') {
      try {
        if (user.role === 'expert') {
          localStorage.setItem('guide-onboarding-pending', '1');
        } else if (user.role === 'participant') {
          localStorage.setItem('participant-onboarding-pending', '1');
        }
      } catch {
        // Keep the onboarding redirect cleanup resilient when storage is disabled.
      }
      window.dispatchEvent(new Event('account-onboarding-ready'));
      const url = new URL(window.location.href);
      url.searchParams.delete('onboarding');
      const nextUrl = `${url.pathname}${url.search ? url.search : ''}${url.hash ? url.hash : ''}`;
      window.history.replaceState(null, '', nextUrl);
    }
  }, [searchParams, searchParamsString, user?.id, user?.role]);

  useEffect(() => {
    const handler = (event: Event) => {
      if (user) return;
      const custom = event as CustomEvent<{ message?: string; next?: string }>;
      setRegisterMessage(custom.detail?.message || null);
      setRegisterNext(custom.detail?.next || null);
      setRegisterOpen(true);
    };
    window.addEventListener('open-register', handler);
    return () => window.removeEventListener('open-register', handler);
  }, [user]);

  useEffect(() => {
    const handler = (event: Event) => {
      if (user) return;
      const custom = event as CustomEvent<{ message?: string; next?: string }>;
      setRegisterOpen(false);
      setLoginMessage(custom.detail?.message || null);
      setLoginNext(custom.detail?.next || null);
      setLoginOpen(true);
    };
    window.addEventListener('open-login', handler);
    return () => window.removeEventListener('open-login', handler);
  }, [user]);

  const openRegister = () => {
    setRegisterMessage(null);
    setRegisterNext(null);
    setRegisterOpen(true);
  };

  const openLogin = () => {
    setLoginMessage(null);
    setLoginNext(null);
    setLoginOpen(true);
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/logout', { method: 'POST' });
    } catch (error) {
      console.error('Logout failed', error);
    } finally {
      setMobileOpen(false);
      queryClient.setQueryData(['me'], null);
      window.dispatchEvent(new Event('auth-changed'));
      router.push('/');
    }
  };

  const handleViewProfile = () => {
    if (!user) return;
    if (user.role === 'expert') {
      router.push('/experts/me');
    } else if (user.role === 'admin') {
      router.push('/admin');
    } else {
      router.push('/participants/me');
    }
    setMobileOpen(false);
  };

  const accountActionLabel = displayUser?.role === 'admin' ? 'Admin Panel' : 'View profile';
  const ownsOrganization = Boolean(
    builderAccess?.organizations?.some(
      (organization) => organization.membership_role === 'org_owner'
    )
  );
  const hasOrganizationAccess = Boolean(builderAccess?.organizations?.length);

  const canSeeItem = (item: NavItem) => {
    if (item.showFor) {
      if (!displayUser) return item.showFor.includes('anonymous');
      if (!item.showFor.includes(displayUser.role)) return false;
      if (
        item.href === '/organizations/create' &&
        (!displayUser.is_verified_expert || ownsOrganization)
      ) return false;
      if (item.href === '/events/community/create' && displayUser.role === 'expert' && !displayUser.is_verified_expert) return false;
      if (item.requiresOrgMember && !(builderAccess?.organizations?.length)) return false;
      return true;
    }
    if (!item.requiresAuth) return true;
    if (!displayUser) return false;
    if (
      item.href === '/organizations/create' &&
      (!displayUser.is_verified_expert || ownsOrganization)
    ) return false;
    if (item.href === '/events/community/create' && displayUser.role === 'expert' && !displayUser.is_verified_expert) return false;
    if (item.requiresOrgMember && !(builderAccess?.organizations?.length)) return false;
    if (!item.requiresRole) return true;
    return item.requiresRole.includes(displayUser.role);
  };

  const hasExactVisibleNavMatch =
    navGroups.some((group) =>
      (group.sections || [{ label: '', items: group.items }]).some((section) =>
        section.items.some((item) => canSeeItem(item) && item.href === pathname)
      )
    ) ||
    navItems.some((item) => canSeeItem(item) && item.href === pathname);
  const isNavItemActive = (href: string) => {
    if (pathname === href) return true;
    if (hasExactVisibleNavMatch) return false;
    return pathname.startsWith(`${href}/`);
  };
  const getNavLabel = (item: NavItem) => {
    if (item.href === '/events') return `Events (${eventsCount})`;
    return item.label;
  };

  const toggleMobileNotifications = () => {
    setMobileOpen(false);
    setMobileNotificationsOpen((value) => {
      const next = !value;
      if (next) markAllNotificationsRead();
      return next;
    });
  };

  const markNotificationRead = (id: string) => {
    if (!user || !id) return;
    queryClient.setQueryData<NotificationsData>(
      ['me-notifications', user.id, user.role],
      (current) => {
        if (!current) return current;
        const notifications = current.notifications.map((item) =>
          item.id === id ? { ...item, read: true } : item
        );
        return {
          ...current,
          notifications,
          unreadCount: notifications.filter((item) => !item.read).length,
        };
      }
    );
    updateNotificationsMutation.mutate({ action: 'mark_read', notificationIds: [id] });
  };

  const markAllNotificationsRead = () => {
    if (!user || notificationIds.length === 0 || !notificationsData?.unreadCount) return;
    queryClient.setQueryData<NotificationsData>(
      ['me-notifications', user.id, user.role],
      (current) => current ? {
        ...current,
        notifications: current.notifications.map((item) => ({ ...item, read: true })),
        unreadCount: 0,
      } : current
    );
    updateNotificationsMutation.mutate({ action: 'mark_read', notificationIds });
  };

  const dismissNotification = (id: string) => {
    if (!user || !id) return;
    queryClient.setQueryData<NotificationsData>(
      ['me-notifications', user.id, user.role],
      (current) => {
        if (!current) return current;
        const notifications = current.notifications.filter((item) => item.id !== id);
        return {
          ...current,
          notifications,
          unreadCount: notifications.filter((item) => !item.read).length,
        };
      }
    );
    updateNotificationsMutation.mutate({ action: 'dismiss', notificationIds: [id] });
  };

  const handleNotificationsOpenChange = (open: boolean) => {
    if (open) markAllNotificationsRead();
  };

  const accountInitial =
    displayUser?.name?.trim()?.charAt(0).toUpperCase() ||
    displayUser?.email?.charAt(0).toUpperCase() ||
    'U';

  return (
    <nav className="sticky top-0 z-30 border-b border-white/10 bg-emerald-950/95 text-white shadow-sm shadow-emerald-950/20 backdrop-blur supports-[backdrop-filter]:bg-emerald-950/80">
      <div className="container mx-auto px-4 py-2">
        <div className="flex min-h-[58px] items-center justify-between gap-3">
          <NavbarBrand />
          <div className="flex items-center gap-2 lg:hidden">
            {!loadingUser && user && (
              <NotificationIconButton
                data={notificationsData}
                expanded={mobileNotificationsOpen}
                controls="mobile-notifications"
                onClick={toggleMobileNotifications}
              />
            )}
            <ThemeToggle className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 p-0 transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300/70" />
            <button
              type="button"
              className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-white/15 bg-white/10 shadow-sm transition-colors hover:bg-white/15"
              onClick={() => {
                setMobileNotificationsOpen(false);
                setMobileOpen((value) => !value);
              }}
              aria-label="Toggle navigation"
              aria-expanded={mobileOpen}
              aria-controls="mobile-navigation"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>

          <DesktopNavbar
            navItems={navItems}
            navGroups={navGroups}
            user={displayUser}
            loadingUser={displayLoadingUser}
            notificationsData={notificationsData}
            openGroup={openGroup}
            hoverCloseTimeoutRef={hoverCloseTimeout}
            accountInitial={accountInitial}
            accountActionLabel={accountActionLabel}
            hasOrganizationAccess={hasOrganizationAccess}
            canSeeItem={canSeeItem}
            isNavItemActive={isNavItemActive}
            getNavLabel={getNavLabel}
            setOpenGroup={setOpenGroup}
            openRegister={openRegister}
            handleViewProfile={handleViewProfile}
            handleLogout={handleLogout}
            handleNotificationsOpenChange={handleNotificationsOpenChange}
            markNotificationRead={markNotificationRead}
            dismissNotification={dismissNotification}
            markAllNotificationsRead={markAllNotificationsRead}
          />
        </div>

        <MobileNavbar
          mobileOpen={mobileOpen}
          navItems={navItems}
          navGroups={navGroups}
          user={displayUser}
          loadingUser={displayLoadingUser}
          accountActionLabel={accountActionLabel}
          hasOrganizationAccess={hasOrganizationAccess}
          canSeeItem={canSeeItem}
          isNavItemActive={isNavItemActive}
          getNavLabel={getNavLabel}
          closeMobileMenu={() => setMobileOpen(false)}
          openRegister={openRegister}
          handleViewProfile={handleViewProfile}
          handleLogout={handleLogout}
        />
        {!loadingUser && user ? (
          <MobileNotificationsPanel
            open={mobileNotificationsOpen}
            data={notificationsData}
            onNavigate={() => setMobileNotificationsOpen(false)}
            onMarkRead={markNotificationRead}
            onMarkAllRead={markAllNotificationsRead}
            onDismiss={dismissNotification}
          />
        ) : null}
      </div>

      <LoginModal
        open={loginOpen}
        onOpenChange={setLoginOpen}
        message={loginMessage}
        next={loginNext}
        onOpenRegister={() => {
          setLoginOpen(false);
          setRegisterMessage(null);
          setRegisterNext(null);
          setRegisterOpen(true);
        }}
      />
      <RegisterModal
        open={registerOpen}
        onOpenChange={setRegisterOpen}
        notice={registerMessage}
        next={registerNext || undefined}
      />
    </nav>
  );
}
