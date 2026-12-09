import { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { brandingAPI } from '../api/axios';

const BrandingContext = createContext(null);

const DEFAULT_FAVICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%234f46e5'/%3E%3Ctext x='16' y='21' text-anchor='middle' font-size='16' font-family='sans-serif' font-weight='bold' fill='white'%3EHR%3C/text%3E%3C/svg%3E";

const DEFAULT_BRANDING = {
  companyName: 'DutyLaunch HRMS',
  companyLogo: '',
  favicon: DEFAULT_FAVICON,
  portalTitle: 'DutyLaunch HRMS',
  primaryColor: '#4f46e5',
  secondaryColor: '#0f172a',
  accentColor: '#06b6d4',
  fontFamily: 'Inter',
  themeMode: 'light',
  headerText: 'HRMS Portal',
  footerText: 'DutyLaunch Solutions Private Limited',
  dashboardWelcomeBanner: {
    enabled: true,
    title: 'Welcome to DutyLaunch HRMS',
    subtitle: 'Manage employees, attendance, leave, and payroll in one place.',
    backgroundImage: '',
  },
};

function darkenHex(hex, percent = 12) {
  try {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return hex;
    const num = parseInt(clean, 16);
    const r = Math.max(0, Math.floor(((num >> 16) & 255) * (1 - percent / 100)));
    const g = Math.max(0, Math.floor(((num >> 8) & 255) * (1 - percent / 100)));
    const b = Math.max(0, Math.floor((num & 255) * (1 - percent / 100)));
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
  } catch {
    return hex;
  }
}

export function BrandingProvider({ children }) {
  const { organization, isMasterAdmin } = useAuth();
  const [publicBranding, setPublicBranding] = useState(DEFAULT_BRANDING);

  useEffect(() => {
    if (organization) return;
    let cancelled = false;
    brandingAPI.getPublic()
      .then((res) => {
        if (!cancelled && res.data?.data) {
          setPublicBranding({ ...DEFAULT_BRANDING, ...res.data.data });
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [organization]);

  const hasWhiteLabel = Boolean(organization?.whiteLabelAddon?.enabled) || organization?.featureFlags?.customBranding === true;

  const branding = isMasterAdmin
    ? { ...DEFAULT_BRANDING, companyName: 'Platform Control Center', portalTitle: 'Master Admin — DutyLaunch HRMS' }
    : organization
      ? (hasWhiteLabel
          ? {
              ...DEFAULT_BRANDING,
              ...(organization.branding || {}),
              companyName: organization.branding?.companyName || organization.companyName || DEFAULT_BRANDING.companyName,
              companyLogo: organization.branding?.companyLogo || organization.companyLogo || '',
              favicon: organization.branding?.favicon || DEFAULT_FAVICON,
              primaryColor: organization.branding?.primaryColor || organization.brandColor || DEFAULT_BRANDING.primaryColor,
            }
          : {
              ...DEFAULT_BRANDING,
              dashboardWelcomeBanner: {
                ...DEFAULT_BRANDING.dashboardWelcomeBanner,
                title: `Welcome to ${organization.companyName || 'DutyLaunch HRMS'}`,
              },
            })
      : publicBranding;

  useEffect(() => {
    const root = document.documentElement;
    const primary = branding.primaryColor || '#4f46e5';
    root.style.setProperty('--brand-primary', primary);
    root.style.setProperty('--brand-primary-dark', darkenHex(primary, 14));
    root.style.setProperty('--brand-secondary', branding.secondaryColor || '#0f172a');
    root.style.setProperty('--brand-accent', branding.accentColor || '#06b6d4');

    if (branding.fontFamily) {
      root.style.fontFamily = `'${branding.fontFamily}', ui-sans-serif, system-ui, sans-serif`;
    }
    if (branding.portalTitle) {
      document.title = branding.portalTitle;
    }
    if (branding.favicon) {
      let link = document.querySelector("link[rel~='icon']");
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = branding.favicon;
    }

    const mode = branding.themeMode || 'light';
    const mq = typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;

    const applyTheme = () => {
      const isDark = mode === 'dark' || (mode === 'auto' && Boolean(mq?.matches));
      root.classList.toggle('dark', isDark);
      root.setAttribute('data-theme', isDark ? 'dark' : 'light');
      root.style.colorScheme = isDark ? 'dark' : 'light';
    };

    applyTheme();
    if (mode === 'auto' && mq) {
      mq.addEventListener?.('change', applyTheme);
      return () => mq.removeEventListener?.('change', applyTheme);
    }
    return undefined;
  }, [branding]);

  return (
    <BrandingContext.Provider value={branding}>
      {children}
    </BrandingContext.Provider>
  );
}

export const useBranding = () => useContext(BrandingContext) || DEFAULT_BRANDING;
