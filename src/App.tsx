import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useDeferredValue,
  useTransition,
  lazy,
  Suspense,
} from 'react';
import {
  Search,
  MapPin,
  ShieldCheck,
  CreditCard,
  Filter,
  CheckCircle2,
  Building,
  PlusCircle,
  Megaphone,
  PhoneCall,
  SlidersHorizontal,
  LayoutGrid,
  Rows3,
} from 'lucide-react';
import { Business, BusinessClaim, BusinessApplication, Category, CommunityFeedback, CommunityStory, CommunityUpdate, EstateZone } from './types';
import { SEED_50_BUSINESSES } from './data/businesses';
import { CATEGORIES } from './data/categories';
import { DEFAULT_OPENING_HOURS } from './data/defaultOpeningHours';
import {
  getStoredCommunityUpdates,
  saveCommunityUpdate,
  updateCommunityUpdateModeration,
  deleteCommunityUpdate,
  getDeletedUpdateIds,
  PURGED_UPDATE_IDS,
} from './data/communityUpdates';
import {
  getStoredCommunityStories,
  saveCommunityStory,
  updateStoryModeration,
  deleteCommunityStory,
  getDeletedStoryIds,
  INITIAL_COMMUNITY_STORIES,
  PURGED_STORY_IDS,
} from './data/communityStories';
import {
  getStoredBusinesses,
  saveCustomizedBusiness,
  getStoredFeedback,
  syncStoryToSupabase,
  fetchStoriesFromSupabase,
  syncUpdateToSupabase,
  fetchUpdatesFromSupabase,
  getSavedClaims,
  saveBusinessClaim,
  fetchClaimsFromSupabase,
  updateClaimStatusInSupabase,
  deleteClaimFromSupabase,
  getStoredApplications,
  saveBusinessApplication,
  fetchApplicationsFromSupabase,
  updateApplicationStatusInSupabase,
  deleteApplicationFromSupabase,
  fetchBusinessesFromSupabase,
  generateBusinessSlug,
  subscribeToApplications,
  subscribeToClaims,
  clearFirestoreQuotaCooldown,
  supabase,
  isSupabaseConfigured,
  PURGED_TEST_BUSINESS_IDS,
  PURGED_TEST_BUSINESS_NAMES,
  PURGED_CLAIM_IDS,
} from './lib/supabase';
import { getWhatsAppChatUrl } from './lib/phoneUtils';
import { updateMerchantPin, sanitizeClaimedBy } from './lib/merchantAuth';
import { sanitizeBusinessPhotos } from './lib/imageCompression';

// Layout & Components
import { Header } from './components/layout/Header';
import { Footer } from './components/layout/Footer';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { MobileZoneDrawer } from './components/places/MobileZoneDrawer';
import { Hero } from './components/home/Hero';
import { CategoryFilter } from './components/directory/CategoryFilter';
import { ZoneFilter } from './components/places/ZoneFilter';
import { SortDropdown } from './components/directory/SortDropdown';
import { EmptyState } from './components/directory/EmptyState';
import { BusinessCard } from './components/businesses/BusinessCard';
import { CommunitySpotlight } from './components/community/spotlight/CommunitySpotlight';
import { CommunityUpdates } from './components/community/updates/CommunityUpdates';
import { MonetizationPlaceholders } from './components/home/MonetizationPlaceholders';
import { JsonLdManager } from './components/seo/JsonLdManager';
import { FloatingShareButton } from './components/ui/FloatingShareButton';
import { FloatingKwestTvWidget } from './components/ui/FloatingKwestTvWidget';
import { NotificationCenter } from './components/notifications/NotificationCenter';
import { NotificationToast } from './components/notifications/NotificationToast';

// Code-split heavy modals (LCP & TBT Optimization: saves >1MB from critical path)
const BusinessDetailModal = lazy(() =>
  import('./components/businesses/BusinessDetailModal').then((m) => ({ default: m.BusinessDetailModal }))
);
const EditBusinessModal = lazy(() =>
  import('./components/businesses/EditBusinessModal').then((m) => ({ default: m.EditBusinessModal }))
);
const ClaimBusinessModal = lazy(() =>
  import('./components/businesses/ClaimBusinessModal').then((m) => ({ default: m.ClaimBusinessModal }))
);
const ListYourBusinessModal = lazy(() =>
  import('./components/businesses/ListYourBusinessModal').then((m) => ({ default: m.ListYourBusinessModal }))
);
const CommunityFeedbackModal = lazy(() =>
  import('./components/community/feedback/CommunityFeedbackModal').then((m) => ({ default: m.CommunityFeedbackModal }))
);
const SubmitUpdateModal = lazy(() =>
  import('./components/community/updates/SubmitUpdateModal').then((m) => ({ default: m.SubmitUpdateModal }))
);
const StoryReaderModal = lazy(() =>
  import('./components/community/spotlight/StoryReaderModal').then((m) => ({ default: m.StoryReaderModal }))
);
const SubmitStoryModal = lazy(() =>
  import('./components/community/spotlight/SubmitStoryModal').then((m) => ({ default: m.SubmitStoryModal }))
);
const EditorialReviewModal = lazy(() =>
  import('./components/community/spotlight/EditorialReviewModal').then((m) => ({ default: m.EditorialReviewModal }))
);
const EmergencyModal = lazy(() =>
  import('./components/EmergencyModal').then((m) => ({ default: m.EmergencyModal }))
);
const AboutModal = lazy(() =>
  import('./components/about/AboutModal').then((m) => ({ default: m.AboutModal }))
);
const LegalModal = lazy(() =>
  import('./components/legal/LegalModal').then((m) => ({ default: m.LegalModal }))
);
const AdEnquiryModal = lazy(() =>
  import('./components/home/AdEnquiryModal').then((m) => ({ default: m.AdEnquiryModal }))
);
const InstallAppModal = lazy(() =>
  import('./components/pwa/InstallAppModal').then((m) => ({ default: m.InstallAppModal }))
);
const SitemapModal = lazy(() =>
  import('./components/seo/SitemapModal').then((m) => ({ default: m.SitemapModal }))
);

// Warm cache for deep-linked visitors so modals open instantly
if (typeof window !== 'undefined') {
  if (window.location.search.includes('biz=') || (window.location.hash && !window.location.hash.includes('story'))) {
    import('./components/businesses/BusinessDetailModal');
  } else if (window.location.search.includes('story=') || window.location.hash.includes('story')) {
    import('./components/community/spotlight/StoryReaderModal');
  }
}
import { trackSearchQuery } from './lib/tracking';
import {
  AppNotification,
  buildLiveNotifications,
  getReadNotificationIds,
  sendNativeNotification,
  saveNotification,
} from './lib/notifications';

export default function App() {
  // 1. Core State
  const [businesses, setBusinesses] = useState<Business[]>(() => {
    return getStoredBusinesses(SEED_50_BUSINESSES);
  });

  const [updates, setUpdates] = useState<CommunityUpdate[]>(() => getStoredCommunityUpdates());
  const [stories, setStories] = useState<CommunityStory[]>(() => getStoredCommunityStories());
  const [claims, setClaims] = useState<BusinessClaim[]>(() => getSavedClaims());
  const [applications, setApplications] = useState<BusinessApplication[]>(() => getStoredApplications());

  // 2. Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [, startCategoryTransition] = useTransition();
  const [selectedZone, setSelectedZone] = useState('all');
  const [, startZoneTransition] = useTransition();
  const [housingAgentsOnly, setHousingAgentsOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [mpesaOnly, setMpesaOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'rating' | 'reviews' | 'name' | 'verified'>('rating');
  const [visibleBizCount, setVisibleBizCount] = useState(16);

  // Mobile View Mode: 'grid' (2 columns, displaying ~4 businesses without scrolling) vs 'comfort' (1 large card)
  const [mobileViewMode, setMobileViewMode] = useState<'grid' | 'comfort'>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('kwest_mobile_view_mode');
        if (saved === 'comfort' || saved === 'grid') return saved;
      } catch {
        // Ignore localStorage access restrictions
      }
    }
    return 'grid'; // Default to grid on mobile as requested!
  });

  const handleSetViewMode = useCallback((mode: 'grid' | 'comfort') => {
    setMobileViewMode(mode);
    try {
      localStorage.setItem('kwest_mobile_view_mode', mode);
    } catch {
      // Ignore localStorage write errors
    }
  }, []);

  useEffect(() => {
    setVisibleBizCount(16);
  }, [searchQuery, selectedCategory, selectedZone, housingAgentsOnly, verifiedOnly, mpesaOnly, sortBy]);

  const handleSelectCategory = useCallback((categoryId: string) => {
    startCategoryTransition(() => {
      setSelectedCategory(categoryId);
    });
  }, []);

  const handleSelectZone = useCallback((zoneId: string) => {
    startZoneTransition(() => {
      setSelectedZone(zoneId);
    });
  }, []);

  // 3. Modal & Drawer States - Synchronously initialized from URL on mount so shared links open instantly with 0ms delay
  const [selectedBusinessForDetails, setSelectedBusinessForDetails] = useState<Business | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const searchParams = new URLSearchParams(window.location.search);
      const bizParam = searchParams.get('biz') || searchParams.get('b') || searchParams.get('business');
      const rawHash = window.location.hash.replace(/^#\/?/, '').trim();
      let targetBiz = (bizParam || rawHash).trim();
      try {
        targetBiz = decodeURIComponent(targetBiz);
      } catch {
        // Ignore URI decode errors
      }
      targetBiz = targetBiz.replace(/\/$/, '').toLowerCase().trim();
      if (!targetBiz || targetBiz.startsWith('story=') || targetBiz.startsWith('view=')) return null;

      const initialList = getStoredBusinesses(SEED_50_BUSINESSES);
      return (
        initialList.find(
          (b) =>
            b.slug?.toLowerCase() === targetBiz ||
            b.id?.toLowerCase() === targetBiz ||
            (b.name && generateBusinessSlug(b.name) === targetBiz) ||
            (b.slug && (b.slug.includes(targetBiz) || targetBiz.includes(b.slug))) ||
            (b.name && (b.name.toLowerCase().includes(targetBiz) || targetBiz.includes(b.name.toLowerCase()))) ||
            (targetBiz.includes('dreadlink') && b.id === 'kw-biz-dreadlink-salon-barbershop') ||
            (targetBiz.includes('nishbaker') && b.id === 'kw-biz-nishbakers')
        ) || null
      );
    } catch {
      return null;
    }
  });

  const [selectedStoryForReading, setSelectedStoryForReading] = useState<CommunityStory | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const searchParams = new URLSearchParams(window.location.search);
      const storyParam =
        searchParams.get('story') ||
        searchParams.get('storyId') ||
        searchParams.get('article') ||
        searchParams.get('s');
      const pathSegments = window.location.pathname.split('/').filter(Boolean);
      const storyFromPath =
        pathSegments.length > 1 && (pathSegments[0] === 'story' || pathSegments[0] === 'stories')
          ? pathSegments[1]
          : null;
      const rawHash = window.location.hash.replace(/^#\/?/, '').trim();
      const hashStory = rawHash.startsWith('story=')
        ? rawHash.replace(/^story=/, '')
        : rawHash.includes('pride') ||
          rawHash.includes('el-nino') ||
          rawHash.includes('education') ||
          rawHash.includes('schools') ||
          rawHash.includes('why-we-built') ||
          rawHash.includes('hammer') ||
          rawHash.includes('free-to-list') ||
          rawHash.includes('list-and-claim')
        ? rawHash
        : null;
      const targetKey = (storyParam || storyFromPath || hashStory || '').toLowerCase().trim();
      if (!targetKey) return null;

      const initialStories = getStoredCommunityStories();
      return (
        initialStories.find((s) => {
          const idMatch = s.id?.toLowerCase() === targetKey;
          const slugMatch = s.slug?.toLowerCase() === targetKey;
          const normTitle = s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
          return idMatch || slugMatch || normTitle === targetKey || normTitle.includes(targetKey);
        }) || null
      );
    } catch {
      return null;
    }
  });

  const [isResolvingDeepLink, setIsResolvingDeepLink] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const searchParams = new URLSearchParams(window.location.search);
      const bizParam = searchParams.get('biz');
      const rawHash = window.location.hash.replace(/^#\/?/, '').trim();
      const targetBiz = (bizParam || rawHash).toLowerCase().trim();
      if (!targetBiz || targetBiz.startsWith('story=') || targetBiz.startsWith('view=')) return false;

      const initialList = getStoredBusinesses(SEED_50_BUSINESSES);
      const found = initialList.some(
        (b) =>
          b.slug?.toLowerCase() === targetBiz ||
          b.id?.toLowerCase() === targetBiz ||
          (b.name && generateBusinessSlug(b.name) === targetBiz) ||
          (b.slug && (b.slug.includes(targetBiz) || targetBiz.includes(b.slug))) ||
          (b.name && (b.name.toLowerCase().includes(targetBiz) || targetBiz.includes(b.name.toLowerCase())))
      );
      return !found;
    } catch {
      return false;
    }
  });

  const [selectedBusinessForEdit, setSelectedBusinessForEdit] = useState<Business | null>(null);
  const [isEditBusinessOpen, setIsEditBusinessOpen] = useState(false);
  const [businessToClaim, setBusinessToClaim] = useState<Business | null>(null);
  const [businessForFeedback, setBusinessForFeedback] = useState<Business | null>(null);
  const [isSubmitStoryOpen, setIsSubmitStoryOpen] = useState(false);
  const [isSubmitUpdateOpen, setIsSubmitUpdateOpen] = useState(false);
  const [isEditorialReviewOpen, setIsEditorialReviewOpen] = useState(false);
  const [isListBusinessOpen, setIsListBusinessOpen] = useState(false);
  const [isEmergencyOpen, setIsEmergencyOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isMobileZoneOpen, setIsMobileZoneOpen] = useState(false);
  const [isAdEnquiryOpen, setIsAdEnquiryOpen] = useState(false);
  const [isNotificationCenterOpen, setIsNotificationCenterOpen] = useState(false);
  const [isInstallAppOpen, setIsInstallAppOpen] = useState(false);
  const [isSitemapOpen, setIsSitemapOpen] = useState(false);
  
  // Dynamic live notifications derived exclusively from real published updates & stories
  const [readNotifIds, setReadNotifIds] = useState<Set<string>>(() => getReadNotificationIds());

  const notifications = useMemo(() => {
    return buildLiveNotifications(updates, stories, readNotifIds);
  }, [updates, stories, readNotifIds]);

  // Unread notification count - only glows when real live items are unread
  const unreadNotificationsCount = useMemo(() => {
    return notifications.filter((n) => !n.isRead).length;
  }, [notifications]);

  const [activeToastNotification, setActiveToastNotification] = useState<AppNotification | null>(null);
  const [legalTab, setLegalTab] = useState<'guidelines' | 'community' | 'privacy' | 'terms' | null>(null);

  // Keep notifications reactive
  useEffect(() => {
    const handleNotifUpdate = () => {
      setReadNotifIds(getReadNotificationIds());
    };
    window.addEventListener('kwest_notifications_updated', handleNotifUpdate);

    return () => {
      window.removeEventListener('kwest_notifications_updated', handleNotifUpdate);
    };
  }, []);

  // Catch beforeinstallprompt globally as soon as App loads
  useEffect(() => {
    const handlePrompt = (e: Event) => {
      e.preventDefault();
      (window as any).__kwestInstallPrompt = e;
      window.dispatchEvent(new CustomEvent('kwest_prompt_ready'));
    };
    window.addEventListener('beforeinstallprompt', handlePrompt);
    return () => window.removeEventListener('beforeinstallprompt', handlePrompt);
  }, []);

  // Cloud sync status state
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [lastCloudSyncTime, setLastCloudSyncTime] = useState<Date | null>(null);

  // Centralized cloud data refresher (Supabase) - optimized for low egress with 30-min TTL caching
  const refreshCloudData = useCallback(async (includeAdminData = false, forceRefresh = false) => {
    setIsSyncingCloud(true);
    try {
      const shouldFetchAdmin = includeAdminData || isEditorialReviewOpen;
      const [remoteBiz, remoteStories, remoteUpdates, remoteClaims, remoteApps] = await Promise.all([
        fetchBusinessesFromSupabase(forceRefresh),
        fetchStoriesFromSupabase(forceRefresh),
        fetchUpdatesFromSupabase(forceRefresh),
        shouldFetchAdmin ? fetchClaimsFromSupabase(forceRefresh) : Promise.resolve(null),
        shouldFetchAdmin ? fetchApplicationsFromSupabase(forceRefresh) : Promise.resolve(null),
      ]);

      if (remoteClaims !== null) {
        setClaims(
          remoteClaims.filter(
            (c) =>
              !PURGED_CLAIM_IDS.has(c.id) &&
              !PURGED_CLAIM_IDS.has(c.business_id) &&
              c.status !== 'rejected' &&
              c.status !== 'archived'
          )
        );
      }
      if (remoteApps !== null) {
        setApplications(remoteApps);
      }
      if (remoteBiz && remoteBiz.length > 0) {
        const isPurged = (b: Business) => {
          if (PURGED_TEST_BUSINESS_IDS.has(b.id)) return true;
          const norm = (b.name || '').toLowerCase().trim();
          if (PURGED_TEST_BUSINESS_NAMES.has(norm)) return true;
          return false;
        };

        const cleanRemote = remoteBiz
          .filter((b) => !isPurged(b))
          .map((b) => ({
            ...b,
            claimedBy: sanitizeClaimedBy(b.claimedBy),
            galleryImages: sanitizeBusinessPhotos(b.galleryImages || [b.heroImage].filter(Boolean) as string[]),
          }));

        setBusinesses((prev) => {
          const remoteMap = new Map(cleanRemote.map((b) => [b.id, b]));
          const updatedPrev = prev.filter((p) => !isPurged(p)).map((p) => {
            if (remoteMap.has(p.id)) {
              const r = remoteMap.get(p.id)!;
              const hasStaleKarura =
                p.id === 'kw-biz-09' &&
                Array.isArray(r.collectiveMembers) &&
                r.collectiveMembers.some((m: any) =>
                  ['mary wanjiku', 'jane muthoni', 'grace achieng', 'beatrice nyambura'].includes(
                    (m.name || '').toLowerCase().trim()
                  )
                );
              return {
                ...p,
                ...r,
                isCollective: r.isCollective !== undefined ? r.isCollective : p.isCollective,
                collectiveMembers:
                  r.collectiveMembers && r.collectiveMembers.length > 0 && !hasStaleKarura
                    ? r.collectiveMembers
                    : p.collectiveMembers,
              };
            }
            return p;
          });
          const prevMap = new Map(updatedPrev.map((p) => [p.id, p]));
          const prevSlugs = new Set(updatedPrev.map((p) => (p.slug || '').toLowerCase().trim()).filter(Boolean));
          const prevNames = new Set(updatedPrev.map((p) => (p.name || '').toLowerCase().trim()).filter(Boolean));

          const newVerifiedRemote = cleanRemote.filter((b) => {
            if (prevMap.has(b.id)) return false;
            const normSlug = (b.slug || '').toLowerCase().trim();
            if (normSlug && prevSlugs.has(normSlug)) return false;
            const normName = (b.name || '').toLowerCase().trim();
            if (normName && prevNames.has(normName)) return false;
            return b.isVerified === true;
          });

          const merged = [...updatedPrev, ...newVerifiedRemote];
          const finalSeenNames = new Set<string>();
          const finalSeenIds = new Set<string>();
          const deduplicated: Business[] = [];
          for (const item of merged) {
            const n = (item.name || '').toLowerCase().trim();
            if (finalSeenNames.has(n) || finalSeenIds.has(item.id)) continue;
            finalSeenNames.add(n);
            finalSeenIds.add(item.id);
            deduplicated.push(item);
          }
          return deduplicated;
        });
      }
      if (remoteStories && remoteStories.length > 0) {
        const deletedIds = getDeletedStoryIds();
        const activeRemote = remoteStories.filter(
          (s) =>
            !deletedIds.has(s.id) &&
            !PURGED_STORY_IDS.has(s.id) &&
            s.id !== 'story-community-safety-security-watch' &&
            s.slug !== 'community-safety-and-crime-vigilance-in-kahawa-west' &&
            !s.id.startsWith('test-') &&
            s.id !== 'story-1788450086647' &&
            s.id !== 'story-02' &&
            s.id !== 'story-01' &&
            s.id !== 'story-03' &&
            (s.id === 'story-1788508956440' || s.id.startsWith('story-user-') || s.id.startsWith('story-'))
        );
        setStories((prev) => {
          const remoteMap = new Map(activeRemote.map((s) => [s.id, s]));
          const combined = activeRemote.concat(
            prev.filter(
              (p) =>
                !remoteMap.has(p.id) &&
                !deletedIds.has(p.id) &&
                !PURGED_STORY_IDS.has(p.id) &&
                p.id !== 'story-community-safety-security-watch' &&
                p.slug !== 'community-safety-and-crime-vigilance-in-kahawa-west' &&
                p.id !== 'story-1788450086647' &&
                p.id !== 'story-02' &&
                p.id !== 'story-01' &&
                p.id !== 'story-03' &&
                !p.id.startsWith('test-') &&
                (p.id === 'story-1788508956440' || p.id.startsWith('story-user-') || p.id.startsWith('story-'))
            )
          );
          // Ensure manifesto story is active featured at index 0, followed by PP2 story
          const pp2Idx = combined.findIndex((s) => s.id === 'story-pp2-graduation-make-sense');
          if (pp2Idx > 0) {
            const [pp2] = combined.splice(pp2Idx, 1);
            combined.unshift(pp2);
          }
          const manifestoIdx = combined.findIndex((s) => s.id === 'story-why-we-built-kahawa-west-directory-free-to-list');
          if (manifestoIdx > 0) {
            const [manifesto] = combined.splice(manifestoIdx, 1);
            combined.unshift(manifesto);
          }
          return combined.map((s, idx) => ({
            ...s,
            featured: idx === 0,
          }));
        });
      }
      if (remoteUpdates && remoteUpdates.length > 0) {
        const deletedIds = getDeletedUpdateIds();
        const activeRemote = remoteUpdates.filter(
          (u) =>
            !deletedIds.has(u.id) &&
            !PURGED_UPDATE_IDS.has(u.id) &&
            (u.id === 'up-iebc-voter-reg-2026' || u.id.startsWith('up-user-') || u.id.startsWith('update-'))
        );
        setUpdates((prev) => {
          const remoteMap = new Map(activeRemote.map((u) => [u.id, u]));
          return activeRemote.concat(
            prev.filter(
              (p) =>
                !remoteMap.has(p.id) &&
                !deletedIds.has(p.id) &&
                !PURGED_UPDATE_IDS.has(p.id) &&
                (p.id === 'up-iebc-voter-reg-2026' || p.id.startsWith('up-user-') || p.id.startsWith('update-'))
            )
          );
        });
      }
      setLastCloudSyncTime(new Date());
    } catch (err) {
      console.warn('Error syncing cloud data:', err);
    } finally {
      setIsSyncingCloud(false);
    }
  }, []);

  // Fetch initial data on mount
  useEffect(() => {
    refreshCloudData();
  }, [refreshCloudData]);

  // Keep claims and applications reactive to window events
  useEffect(() => {
    const handleAppsUpdate = (e: any) => {
      if (e.detail && Array.isArray(e.detail)) {
        setApplications(e.detail);
      }
    };
    const handleClaimsUpdate = (e: any) => {
      if (e.detail && Array.isArray(e.detail)) {
        setClaims(e.detail);
      }
    };
    window.addEventListener('kwest_applications_updated', handleAppsUpdate);
    window.addEventListener('kwest_claims_updated', handleClaimsUpdate);

    return () => {
      window.removeEventListener('kwest_applications_updated', handleAppsUpdate);
      window.removeEventListener('kwest_claims_updated', handleClaimsUpdate);
    };
  }, []);

  // Sync cached directory data when Editorial Review desk opens (live claims & applications come from onSnapshot below)
  useEffect(() => {
    if (isEditorialReviewOpen) {
      refreshCloudData(false, false);
    }
  }, [isEditorialReviewOpen, refreshCloudData]);

  // Realtime multi-device subscription to Google Firebase Firestore changes
  // Only connect listeners when Editorial Review desk is open to prevent tens of thousands
  // of unnecessary document reads from public visitors, protecting the daily free quota.
  useEffect(() => {
    if (!isEditorialReviewOpen) return;

    let unsubApps: (() => void) | undefined;
    let unsubClaims: (() => void) | undefined;

    try {
      unsubApps = subscribeToApplications(
        (remoteApps) => {
          if (Array.isArray(remoteApps) && remoteApps.length > 0) {
            setApplications(remoteApps);
          }
        },
        (err) => console.warn('Realtime Firebase applications listener notice:', err.message)
      );
    } catch (err) {
      console.warn('Realtime Firebase applications subscription notice:', err);
    }

    try {
      unsubClaims = subscribeToClaims(
        (remoteClaims) => {
          if (Array.isArray(remoteClaims)) {
            setClaims(
              remoteClaims.filter(
                (c) =>
                  !PURGED_CLAIM_IDS.has(c.id || '') &&
                  !PURGED_CLAIM_IDS.has(c.business_id) &&
                  (c.status as string) !== 'rejected' &&
                  (c.status as string) !== 'archived'
              )
            );
          }
        },
        (err) => console.warn('Realtime Firebase claims listener notice:', err.message)
      );
    } catch (err) {
      console.warn('Realtime Firebase claims subscription notice:', err);
    }

    return () => {
      if (unsubApps) unsubApps();
      if (unsubClaims) unsubClaims();
    };
  }, [isEditorialReviewOpen]);

  // 3b. Businesses with active special resident offers
  const businessesWithOffers = useMemo(() => {
    return businesses.filter((b) => Boolean(b.specialOffer));
  }, [businesses]);

  // 4. Check URL hash, search query parameters & pathname for SEO deep linking (e.g. #slug, ?biz=, ?story=, ?view=)
  useEffect(() => {
    const handleUrlRoute = () => {
      // A. Query Param Parsing
      const searchParams = new URLSearchParams(window.location.search);
      const bizParam = searchParams.get('biz') || searchParams.get('b') || searchParams.get('business');
      const storyParam =
        searchParams.get('story') ||
        searchParams.get('storyId') ||
        searchParams.get('article') ||
        searchParams.get('s');
      const viewParam = searchParams.get('view');
      const catParam = searchParams.get('category');
      const zoneParam = searchParams.get('zone');

      // B. Pathname Parsing (e.g. /story/kahawa-pride-fc or /stories/story-02)
      const pathSegments = window.location.pathname.split('/').filter(Boolean);
      let storyFromPath: string | null = null;
      if (pathSegments.length > 0) {
        if (pathSegments[0] === 'story' || pathSegments[0] === 'stories') {
          storyFromPath = pathSegments[1] || null;
        }
      }

      if (catParam) {
        setSelectedCategory(catParam);
      }
      if (zoneParam) {
        setSelectedZone(zoneParam);
      }
      if (viewParam) {
        if (viewParam === 'sitemap') setIsSitemapOpen(true);
        else if (viewParam === 'emergency') setIsEmergencyOpen(true);
        else if (viewParam === 'list-business') setIsListBusinessOpen(true);
        else if (viewParam === 'promote') setIsAdEnquiryOpen(true);
        else if (viewParam === 'about') setIsAboutOpen(true);
        else if (viewParam === 'guidelines') setLegalTab('guidelines');
        else if (viewParam === 'community-standards') setLegalTab('community');
        else if (viewParam === 'privacy') setLegalTab('privacy');
        else if (viewParam === 'terms') setLegalTab('terms');
      }

      // Ad Campaign & Billboard Deep Linking (?ad=, ?billboard=, #homepage-main-promo-banner)
      const adParam = searchParams.get('ad') || searchParams.get('billboard') || searchParams.get('promo');
      const hashClean = window.location.hash.replace(/^#\/?/, '').trim();
      if (adParam || hashClean === 'homepage-main-promo-banner' || hashClean === 'ad' || hashClean === 'billboard' || hashClean.includes('karura-collective')) {
        setTimeout(() => {
          const promoEl = document.getElementById('homepage-main-promo-banner');
          if (promoEl) {
            promoEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }, 400);
      }

      // 1. Story matching from query param (?story=...) or pathname (/story/...)
      const allStories = stories.length > 0 ? stories : INITIAL_COMMUNITY_STORIES;
      const targetStoryFromQueryOrPath = storyParam || storyFromPath;

      if (targetStoryFromQueryOrPath) {
        const targetStoryKey = decodeURIComponent(targetStoryFromQueryOrPath).toLowerCase().trim();
        const foundStory = allStories.find((s) => {
          const idMatch = s.id?.toLowerCase() === targetStoryKey;
          const slugMatch = s.slug?.toLowerCase() === targetStoryKey;
          const titleNormalized = s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
          const titleMatch =
            titleNormalized === targetStoryKey ||
            titleNormalized.includes(targetStoryKey) ||
            targetStoryKey.includes(titleNormalized);
          const fuzzyKahawaPride =
            (targetStoryKey.includes('kahawa-pride') ||
              targetStoryKey.includes('pride-fc') ||
              targetStoryKey.includes('pride') ||
              targetStoryKey.includes('soccer') ||
              targetStoryKey.includes('football') ||
              targetStoryKey.includes('1788508956440') ||
              targetStoryKey.includes('1788450086647') ||
              targetStoryKey.includes('1788342289836')) &&
            (s.id === 'story-1788508956440' || s.id === 'story-1788450086647' || s.id === 'story-1788342289836' || s.id === 'story-02' || s.slug?.includes('pride') || s.title.toLowerCase().includes('pride'));
          const fuzzyCongo =
            targetStoryKey.includes('congo') &&
            (s.id === 'story-01' || s.slug?.includes('congo') || s.title.toLowerCase().includes('congo'));
          const fuzzyJacaranda =
            targetStoryKey.includes('jacaranda') &&
            (s.id === 'story-03' || s.slug?.includes('jacaranda') || s.title.toLowerCase().includes('jacaranda'));

          return idMatch || slugMatch || titleMatch || fuzzyKahawaPride || fuzzyCongo || fuzzyJacaranda;
        });

        if (foundStory) {
          setSelectedStoryForReading(foundStory);
          return;
        }
      }

      // 2. Hash-based routing check (#story=... or #biz-slug or #story-02 or #kahawa-pride-fc)
      const rawHash = window.location.hash.replace(/^#\/?/, '').trim();
      const decodedHash = rawHash ? decodeURIComponent(rawHash).toLowerCase() : '';

      if (decodedHash) {
        // Check if hash matches any story (either explicit prefix or matching slug/id)
        const foundStoryFromHash = allStories.find((s) => {
          const cleanHash = decodedHash.replace(/^story=/, '');
          const idMatch = s.id?.toLowerCase() === cleanHash;
          const slugMatch = s.slug?.toLowerCase() === cleanHash;
          const titleNormalized = s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
          const titleMatch = titleNormalized === cleanHash || titleNormalized.includes(cleanHash);
          const fuzzyKahawaPride =
            (cleanHash.includes('pride') || cleanHash.includes('kahawa-pride') || cleanHash.includes('football') || cleanHash.includes('soccer') || cleanHash.includes('1788508956440') || cleanHash.includes('1788450086647') || cleanHash.includes('1788342289836')) &&
            (s.id === 'story-1788508956440' || s.id === 'story-1788450086647' || s.id === 'story-1788342289836' || s.id === 'story-02' || s.slug?.includes('pride') || s.title.toLowerCase().includes('pride'));
          const fuzzyCongo =
            cleanHash.includes('congo') &&
            (s.id === 'story-01' || s.slug?.includes('congo') || s.title.toLowerCase().includes('congo'));
          const fuzzyJacaranda =
            cleanHash.includes('jacaranda') &&
            (s.id === 'story-03' || s.slug?.includes('jacaranda') || s.title.toLowerCase().includes('jacaranda'));

          return idMatch || slugMatch || titleMatch || fuzzyKahawaPride || fuzzyCongo || fuzzyJacaranda;
        });

        if (foundStoryFromHash) {
          setSelectedStoryForReading(foundStoryFromHash);
          return;
        }
      }

      // 3. Business matching from either query parameter (?biz=...) OR hash (#slug)
      const targetBiz = (bizParam || decodedHash).toLowerCase().trim();
      if (targetBiz && !targetBiz.startsWith('story=')) {
        // 1. Direct slug or ID match
        let found = businesses.find(
          (b) => b.slug?.toLowerCase() === targetBiz || b.id?.toLowerCase() === targetBiz
        );

        // 2. Name-derived slug match
        if (!found) {
          found = businesses.find((b) => b.name && generateBusinessSlug(b.name) === targetBiz);
        }

        // 3. Partial/fuzzy match for long names or variants (e.g. swim, guest-house, kj, etc.)
        if (!found) {
          found = businesses.find(
            (b) =>
              (b.slug && (b.slug.includes(targetBiz) || targetBiz.includes(b.slug))) ||
              (b.name && (b.name.toLowerCase().includes(targetBiz) || targetBiz.includes(b.name.toLowerCase())))
          );
        }

        // 4. Fallback for Kimondo Tech, Bonata Cleaners, Bewai Transporters
        if (!found && (targetBiz.includes('kimondo') || targetBiz.includes('laptop-repair'))) {
          found = businesses.find(
            (b) => b.id === 'kw-biz-kimondo-tech' || b.slug?.includes('kimondo') || b.name.toLowerCase().includes('kimondo')
          );
        }
        if (!found && targetBiz.includes('bonata')) {
          found = businesses.find(
            (b) => b.id === 'kw-biz-bonata-cleaners' || b.slug?.includes('bonata') || b.name.toLowerCase().includes('bonata')
          );
        }
        if (!found && targetBiz.includes('bewai')) {
          found = businesses.find(
            (b) => b.id === 'kw-biz-bewai-transporters' || b.slug?.includes('bewai') || b.name.toLowerCase().includes('bewai')
          );
        }
        if (!found && targetBiz.includes('dreadlink')) {
          found = businesses.find(
            (b) => b.id === 'kw-biz-dreadlink-salon-barbershop' || b.slug?.includes('dreadlink') || b.name.toLowerCase().includes('dreadlink')
          );
        }
        if (!found && targetBiz.includes('nishbaker')) {
          found = businesses.find(
            (b) => b.id === 'kw-biz-nishbakers' || b.slug?.includes('nishbaker') || b.name.toLowerCase().includes('nishbaker')
          );
        }

        // 5. Fallback for seed business variants
        if (!found && (targetBiz.includes('furniture-crafts') || targetBiz.includes('furniture'))) {
          found = businesses.find(
            (b) =>
              b.category === 'hardware-construction' &&
              (b.subCategory?.toLowerCase().includes('furniture') ||
                b.name.toLowerCase().includes('furniture') ||
                b.name.toLowerCase().includes('ukweli'))
          );
        }

        if (found) {
          setSelectedBusinessForDetails(found);
          setIsResolvingDeepLink(false);
          if (found.slug && window.location.hash.replace('#', '') !== found.slug && !bizParam) {
            window.history.replaceState(null, '', `#${found.slug}`);
          }
        }
      }
    };

    handleUrlRoute();
    window.addEventListener('hashchange', handleUrlRoute);
    window.addEventListener('popstate', handleUrlRoute);
    return () => {
      window.removeEventListener('hashchange', handleUrlRoute);
      window.removeEventListener('popstate', handleUrlRoute);
    };
  }, [businesses, stories]);

  // Deep-link safety fallback timeout to prevent infinite loader
  useEffect(() => {
    if (isResolvingDeepLink) {
      const timer = setTimeout(() => {
        setIsResolvingDeepLink(false);
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [isResolvingDeepLink]);

  // 5. Category Counts
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    businesses.forEach((b) => {
      counts[b.category] = (counts[b.category] || 0) + 1;
    });
    return counts;
  }, [businesses]);

  // 6. Zone Counts
  const zoneCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    businesses.forEach((b) => {
      counts[b.zone] = (counts[b.zone] || 0) + 1;
    });
    return counts;
  }, [businesses]);

  // 7. Filtered and Sorted Businesses (uses deferredSearchQuery so typing has 0ms frame lag)
  const filteredBusinesses = useMemo(() => {
    return businesses
      .filter((b) => {
        // Search query matching name, description, landmark, services, subCategory, tags
        if (deferredSearchQuery.trim()) {
          const q = deferredSearchQuery.toLowerCase().trim();
          const matchesName = b.name.toLowerCase().includes(q);
          const matchesDesc = b.description.toLowerCase().includes(q);
          const matchesLandmark = b.landmark.toLowerCase().includes(q);
          const matchesZone = b.zone.toLowerCase().includes(q) || (b.customZone ? b.customZone.toLowerCase().includes(q) : false);
          const matchesSubCat = b.subCategory?.toLowerCase().includes(q);
          const matchesServices = b.services?.some((s) => s.toLowerCase().includes(q));

          if (!matchesName && !matchesDesc && !matchesLandmark && !matchesZone && !matchesSubCat && !matchesServices) {
            return false;
          }
        }

        // Category filter
        if (selectedCategory !== 'all' && b.category !== selectedCategory) {
          return false;
        }

        // Zone filter
        if (selectedZone !== 'all') {
          if (selectedZone === 'Other (Kahawa West Area)') {
            if (b.zone !== 'Other (Kahawa West Area)') return false;
          } else if (b.zone !== selectedZone) {
            return false;
          }
        }

        // Housing & Rent Collecting Agents filter
        if (housingAgentsOnly && b.category !== 'home-rentals') {
          return false;
        }

        // Verified filter
        if (verifiedOnly && !b.isVerified && !b.isClaimed) {
          return false;
        }

        // M-Pesa filter
        if (mpesaOnly && !b.mpesa) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'rating') return (b.rating ?? 0) - (a.rating ?? 0);
        if (sortBy === 'reviews') return (b.reviewCount ?? 0) - (a.reviewCount ?? 0);
        if (sortBy === 'verified') {
          if (a.isClaimed !== b.isClaimed) return a.isClaimed ? -1 : 1;
          if (a.isVerified !== b.isVerified) return a.isVerified ? -1 : 1;
          return (b.rating ?? 0) - (a.rating ?? 0);
        }
        if (sortBy === 'name') return (a.name || '').localeCompare(b.name || '');
        return 0;
      });
  }, [businesses, deferredSearchQuery, selectedCategory, selectedZone, housingAgentsOnly, verifiedOnly, mpesaOnly, sortBy]);

  // Handlers for Businesses (memoized callbacks prevent re-rendering cards)
  const handleViewDetails = useCallback((business: Business) => {
    setSelectedBusinessForDetails(business);
    window.history.replaceState(null, '', `#${business.slug}`);
  }, []);

  const handleCloseDetails = useCallback(() => {
    setSelectedBusinessForDetails(null);
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  const handleClaim = useCallback((business: Business) => {
    setBusinessToClaim(business);
  }, []);

  const handleOpenEditBusiness = (business: Business) => {
    setSelectedBusinessForEdit(business);
    setIsEditBusinessOpen(true);
  };

  const handleBusinessUpdated = (updatedBusiness: Business) => {
    setBusinesses((prev) =>
      prev.map((b) => (b.id === updatedBusiness.id ? updatedBusiness : b))
    );
    if (selectedBusinessForDetails?.id === updatedBusiness.id) {
      setSelectedBusinessForDetails(updatedBusiness);
      if (updatedBusiness.slug) {
        window.history.replaceState(null, '', `#${updatedBusiness.slug}`);
      }
    }
    saveCustomizedBusiness(updatedBusiness);
  };

  const handleClaimSubmitted = (claim: BusinessClaim) => {
    setClaims((prev) => {
      const filtered = prev.filter((c) => c.business_id !== claim.business_id && c.id !== claim.id);
      return [claim, ...filtered];
    });
    // The business stays strictly unverified and unclaimed in live directory until approved in Editorial Desk
  };

  const handleApplicationSubmitted = (application: BusinessApplication) => {
    setApplications((prev) => {
      const filtered = prev.filter((a) => a.id !== application.id);
      return [application, ...filtered];
    });
    // The new listing application stays strictly in pending queue until approved in Editorial Desk
  };

  const handleApproveClaim = async (claimIdOrBizId: string) => {
    await updateClaimStatusInSupabase(claimIdOrBizId, 'verified');
    const claimRecord = claims.find((c) => c.business_id === claimIdOrBizId || c.id === claimIdOrBizId);
    const targetBizId = claimRecord?.business_id || claimIdOrBizId;

    setClaims((prev) =>
      prev.map((c) =>
        c.business_id === targetBizId || c.id === claimIdOrBizId
          ? { ...c, status: 'verified' as const }
          : c
      )
    );

    setBusinesses((prev) => {
      return prev.map((b) => {
        if (b.id === targetBizId || b.slug === targetBizId) {
          const details = claimRecord?.claimed_details || {};
          const customName = details.customName || claimRecord?.business_name;
          const customTagline = details.customTagline;
          const customZone = details.customZone;
          const customLandmark = details.customLandmark;
          const customPhotos = details.photos;
          const customServices = details.services;
          const customMpesa = details.mpesa;
          const customSocialLinks = details.socialLinks;
          const customDesc = details.customDescription;

          const verifiedBiz: Business = {
            ...b,
            ...details,
            id: b.id,
            slug: b.slug,
            name: customName || b.name,
            tagline: customTagline || b.tagline,
            zone: (customZone || b.zone) as EstateZone,
            customZone: customZone || b.customZone,
            landmark: customLandmark || b.landmark,
            addressDetails: customLandmark
              ? `${customLandmark}, ${customZone || b.customZone || b.zone}, Kahawa West`
              : b.addressDetails,
            description: customDesc || b.description,
            heroImage: customPhotos && customPhotos.length > 0 ? customPhotos[0] : b.heroImage,
            galleryImages: customPhotos && customPhotos.length > 0 ? customPhotos : b.galleryImages,
            services: customServices && customServices.length > 0 ? customServices : b.services,
            mpesa: customMpesa || b.mpesa,
            socialLinks: customSocialLinks || b.socialLinks,
            isVerified: true,
            isClaimed: true,
            claimedBy: claimRecord
              ? `${claimRecord.full_name} (${claimRecord.business_role || 'Owner'})`
              : b.claimedBy || 'Verified Owner',
            phone: claimRecord?.phone_number || details.customPhone || b.phone,
            whatsapp: claimRecord?.whatsapp_number || details.customWhatsapp || b.whatsapp,
            email: claimRecord?.email || details.customEmail || b.email,
          };

          if (details.merchantPin) {
            updateMerchantPin(b.slug, details.merchantPin);
            updateMerchantPin(b.id, details.merchantPin);
          }

          saveCustomizedBusiness(verifiedBiz);
          if (selectedBusinessForDetails?.id === b.id) {
            setSelectedBusinessForDetails(verifiedBiz);
          }
          return verifiedBiz;
        }
        return b;
      });
    });

    // Offer to immediately send verified badge notice & live link on WhatsApp
    if (claimRecord) {
      const contact = claimRecord.whatsapp_number || claimRecord.phone_number;
      if (contact) {
        const liveLink = `https://www.kahawawestdirectory.co.ke/?biz=${targetBizId}`;
        const claimApprovalMsg = `Hello ${claimRecord.full_name || 'Merchant'}, congratulations! Your ownership claim for "${claimRecord.business_name || targetBizId}" has been verified and APPROVED on the Kahawa West Community Directory! 🎉\n\nYour verified merchant badge is now active. View your live listing here:\n${liveLink}\n\nWelcome to the KWEST business network!`;
        const waUrl = getWhatsAppChatUrl(contact, claimApprovalMsg);

        setTimeout(() => {
          const notify = confirm(
            `🎉 Claim for "${claimRecord.business_name || targetBizId}" verified!\n\nWould you like to open WhatsApp now to send ${claimRecord.full_name} their verified badge notice and live link?`
          );
          if (notify) {
            window.open(waUrl, '_blank');
          }
        }, 300);
      }
    }
  };

  const handleRejectClaim = async (businessId: string, reason?: string) => {
    await updateClaimStatusInSupabase(businessId, 'rejected');
    setClaims((prev) =>
      prev.map((c) =>
        c.business_id === businessId || c.id === businessId
          ? { ...c, status: 'rejected' as const, notes: reason ? `${c.notes || ''} [Rejected: ${reason}]` : c.notes }
          : c
      )
    );
  };

  const handleDeleteClaim = async (businessId: string) => {
    await deleteClaimFromSupabase(businessId);
    setClaims((prev) => prev.filter((c) => c.business_id !== businessId && c.id !== businessId));
  };

  const handleApproveApplication = async (app: BusinessApplication) => {
    await updateApplicationStatusInSupabase(app.id || '', 'approved');
    setApplications((prev) =>
      prev.map((a) => (a.id === app.id ? { ...a, status: 'approved' as const } : a))
    );

    // Convert approved application to fully verified and live directory Business
    const newBizId = `kw-biz-${Date.now()}`;
    const newSlug = generateBusinessSlug(app.name);
    const approvedBusiness: Business = {
      id: newBizId,
      slug: newSlug,
      name: app.name,
      tagline: `${app.category} in ${app.customZone || app.zone}, Kahawa West`,
      category: app.category,
      subCategory: app.subCategory,
      zone: app.zone,
      customZone: app.customZone,
      landmark: app.landmark,
      addressDetails: `${app.landmark}, ${app.customZone || app.zone}, Kahawa West`,
      phone: app.phone,
      whatsapp: app.whatsapp || app.phone,
      email: app.email,
      isVerified: true,
      isClaimed: true,
      claimedBy: (app.applicantRole === 'Listing on Behalf of Owner' || (app.notes && app.notes.includes('Behalf')))
        ? `${app.applicantName || 'Manager'} (Manager)`
        : `${app.applicantName} (${app.applicantRole || 'Owner'})`,
      rating: 5.0,
      reviewCount: 1,
      priceLevel: 'Moderate',
      heroImage: app.heroImage || '/hero.webp',
      galleryImages: sanitizeBusinessPhotos(app.galleryImages && app.galleryImages.length > 0 ? app.galleryImages : [app.heroImage].filter(Boolean) as string[]),
      description: app.description,
      services: app.services || [],
      features: ['Lipa na M-Pesa Available', 'Local Kahawa West Resident Owned', 'Verified Contact'],
      socialLinks: app.socialLinks || (app.website || app.facebook || app.instagram || app.tiktok ? {
        website: app.website,
        facebook: app.facebook,
        instagram: app.instagram,
        tiktok: app.tiktok,
        whatsapp: app.whatsapp || app.phone,
      } : undefined),
      mpesa: app.mpesaNumber
        ? {
            type: (app.mpesaType as 'Till' | 'Pochi la Biashara' | 'Paybill' | 'Send Money') || 'Till',
            number: app.mpesaNumber,
            accountName: app.name.toUpperCase(),
          }
        : undefined,
      openingHours: DEFAULT_OPENING_HOURS,
      coordinates: { lat: -1.1850, lng: 36.8850 },
      createdAt: new Date().toISOString(),
    };

    await saveCustomizedBusiness(approvedBusiness);
    setBusinesses((prev) => [approvedBusiness, ...prev]);

    // Offer to immediately send approval notification & live link to applicant via WhatsApp
    const applicantPhone = app.whatsapp || app.applicantPhone || app.phone;
    if (applicantPhone) {
      const liveLink = `https://www.kahawawestdirectory.co.ke/?biz=${newSlug}`;
      const approvalMsg = `Hello ${app.applicantName || 'Merchant'}, congratulations! Your business "${app.name}" in ${app.zone} has been APPROVED and published to the live Kahawa West Community Directory! 🎉\n\nView your official live listing here:\n${liveLink}\n\nWelcome to the KWEST local merchant network!`;
      const waUrl = getWhatsAppChatUrl(applicantPhone, approvalMsg);

      setTimeout(() => {
        const notify = confirm(
          `🎉 "${app.name}" is now live on the directory!\n\nWould you like to open WhatsApp now to send ${app.applicantName || 'the owner'} (${applicantPhone}) their congratulations message and live directory link?`
        );
        if (notify) {
          window.open(waUrl, '_blank');
        }
      }, 300);
    }
  };

  const handleRejectApplication = async (appId: string, reason?: string) => {
    await updateApplicationStatusInSupabase(appId, 'rejected');
    setApplications((prev) =>
      prev.map((a) =>
        a.id === appId
          ? { ...a, status: 'rejected' as const, notes: reason ? `${a.notes || ''} [Rejected: ${reason}]` : a.notes }
          : a
      )
    );
  };

  const handleDeleteApplication = async (appId: string) => {
    await deleteApplicationFromSupabase(appId);
    setApplications((prev) => prev.filter((a) => a.id !== appId));
  };

  const handleToggleVerifyBusiness = async (business: Business) => {
    const updated: Business = {
      ...business,
      isVerified: !business.isVerified,
    };
    await saveCustomizedBusiness(updated);
    setBusinesses((prev) => prev.map((b) => (b.id === business.id ? updated : b)));
    if (selectedBusinessForDetails?.id === business.id) {
      setSelectedBusinessForDetails(updated);
    }
  };

  const handleBusinessAdded = (newBusiness: Business) => {
    setBusinesses((prev) => [newBusiness, ...prev]);
    setSelectedBusinessForDetails(newBusiness);
  };

  const handleClaimSuccess = (_updatedBusiness: Business, claim: BusinessClaim) => {
    handleClaimSubmitted(claim);
  };

  const handleFeedbackSubmitted = (feedback: CommunityFeedback) => {
    setBusinesses((prev) =>
      prev.map((b) => {
        if (b.id === feedback.businessId) {
          const newReviewCount = b.reviewCount + 1;
          const newRating = Number(((b.rating * b.reviewCount + feedback.rating) / newReviewCount).toFixed(1));
          const updated = {
            ...b,
            rating: newRating,
            reviewCount: newReviewCount,
          };
          saveCustomizedBusiness(updated);
          return updated;
        }
        return b;
      })
    );
  };

  // Handlers for Stories
  const handleStorySubmitted = (newStory: CommunityStory) => {
    saveCommunityStory(newStory);
    syncStoryToSupabase(newStory);
    setStories((prev) => [newStory, ...prev.filter((s) => s.id !== newStory.id)]);
  };

  const handleApproveStory = (storyId: string, featured?: boolean) => {
    setStories((prev) => {
      const updated = prev.map((s) => {
        if (s.id === storyId) {
          return { ...s, status: 'published' as const, featured: featured !== undefined ? featured : s.featured };
        }
        if (featured) {
          return { ...s, featured: false };
        }
        return s;
      });
      const target = updated.find((s) => s.id === storyId);
      if (target) {
        syncStoryToSupabase(target);
      }
      return updated;
    });
    updateStoryModeration(storyId, 'published', featured);
  };

  const handleRejectStory = (storyId: string, reason: string) => {
    setStories((prev) => {
      const updated = prev.map((s) => {
        if (s.id === storyId) {
          return { ...s, status: 'rejected' as const, rejectionReason: reason, featured: false };
        }
        return s;
      });
      const target = updated.find((s) => s.id === storyId);
      if (target) {
        syncStoryToSupabase(target);
      }
      return updated;
    });
    updateStoryModeration(storyId, 'rejected', false, reason);
  };

  const handleDeleteStory = (storyId: string) => {
    const updated = deleteCommunityStory(storyId);
    setStories(updated);
    if (selectedStoryForReading?.id === storyId) {
      setSelectedStoryForReading(null);
    }
  };

  const handleUpdateStoryContent = (updatedStory: CommunityStory) => {
    saveCommunityStory(updatedStory);
    syncStoryToSupabase(updatedStory);
    setStories((prev) => prev.map((s) => (s.id === updatedStory.id ? updatedStory : s)));
    setSelectedStoryForReading((prev) => (prev?.id === updatedStory.id ? updatedStory : prev));
  };

  const handleReadStory = (story: CommunityStory) => {
    setSelectedStoryForReading(story);
    const storyKey = story.slug || story.id;
    const searchParams = new URLSearchParams(window.location.search);
    searchParams.set('view', 'stories');
    searchParams.set('story', storyKey);
    const newUrl = `${window.location.pathname}?${searchParams.toString()}`;
    window.history.pushState(null, '', newUrl);
  };

  const handleCloseStoryReader = () => {
    setSelectedStoryForReading(null);
    const searchParams = new URLSearchParams(window.location.search);
    searchParams.delete('story');
    searchParams.delete('storyId');
    searchParams.delete('article');
    if (searchParams.get('view') === 'stories') {
      searchParams.delete('view');
    }
    const newSearch = searchParams.toString();
    const newUrl = newSearch ? `${window.location.pathname}?${newSearch}` : window.location.pathname;
    window.history.pushState(null, '', newUrl);
  };

  const handleLikeStory = (storyId: string) => {
    setStories((prev) =>
      prev.map((s) => (s.id === storyId ? { ...s, likes: (s.likes || 0) + 1 } : s))
    );
  };

  const handleDislikeStory = (storyId: string) => {
    setStories((prev) =>
      prev.map((s) => (s.id === storyId ? { ...s, dislikes: (s.dislikes || 0) + 1 } : s))
    );
  };

  // Handlers for Community Updates
  const handleUpdateSubmitted = (newUpdate: CommunityUpdate) => {
    saveCommunityUpdate(newUpdate);
    syncUpdateToSupabase(newUpdate);
    setUpdates(getStoredCommunityUpdates());

    const isUrgent = newUpdate.urgencyLevel === 'critical' || newUpdate.urgencyLevel === 'high' || newUpdate.type === 'alert';
    const notif: AppNotification = {
      id: `notif-update-${newUpdate.id}`,
      title: isUrgent
        ? `🚨 URGENT EMERGENCY POST: ${newUpdate.title}`
        : `📢 New Notice Submitted: ${newUpdate.title}`,
      body: `From ${newUpdate.author} (${newUpdate.authorPhone || 'No Phone'}). Pending editorial approval.`,
      type: 'update',
      time: 'Just now',
      badge: isUrgent ? 'Urgent Alert' : 'Pending Review',
      isRead: false,
      relatedZone: newUpdate.zone,
    };

    saveNotification(notif);
    setActiveToastNotification(notif);

    if (isUrgent) {
      sendNativeNotification(`🚨 EMERGENCY POST: ${newUpdate.title}`, {
        body: `Submitted by ${newUpdate.author} in ${newUpdate.location}. Open Editorial Desk to review.`,
      });
    }
  };

  const handleApproveUpdate = (updateId: string) => {
    const updated = updateCommunityUpdateModeration(updateId, 'published');
    setUpdates(updated);
    const item = updated.find((u) => u.id === updateId);
    if (item) {
      syncUpdateToSupabase(item);
    }
  };

  const handleRejectUpdate = (updateId: string, reason: string) => {
    const updated = updateCommunityUpdateModeration(updateId, 'rejected', reason);
    setUpdates(updated);
    const item = updated.find((u) => u.id === updateId);
    if (item) {
      syncUpdateToSupabase(item);
    }
  };

  const handleDeleteUpdate = (updateId: string) => {
    const updated = deleteCommunityUpdate(updateId);
    setUpdates(updated);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedZone('all');
    setHousingAgentsOnly(false);
    setVerifiedOnly(false);
    setMpesaOnly(false);
    setSortBy('rating');
  };

  const scrollToNoticeboard = () => {
    const el = document.getElementById('community-hub-section') || document.getElementById('community-spotlight-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const scrollToDirectory = () => {
    const el = document.getElementById('directory-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const scrollToSearch = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const input = document.querySelector('input[type="text"]') as HTMLInputElement;
    if (input) {
      input.focus();
    }
  };

  const handleShareKwest = async () => {
    const shareTitle = 'KWEST | Kahawa West Business Directory';
    const shareText =
      'Discover verified local businesses, fundis, emergency contacts & shops in Kahawa West on KWEST (kahawawestdirectory.co.ke)';
    const url = typeof window !== 'undefined' ? window.location.origin : 'https://www.kahawawestdirectory.co.ke';
    const fullUrl = url.endsWith('/') ? url : `${url}/`;

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: fullUrl,
        });
        return;
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
      }
    }

    const waUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${fullUrl}`)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const pendingCount =
    stories.filter((s) => s.status === 'pending_review').length +
    updates.filter((u) => u.status === 'pending_review').length;

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col font-sans antialiased text-stone-900 selection:bg-emerald-700 selection:text-white pb-16 md:pb-0">
      {/* Skip to Main Content for Accessibility Screen Readers & Agentic Navigation */}
      <a
        href="#directory-section"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2.5 focus:bg-emerald-700 focus:text-white focus:rounded-xl focus:shadow-xl focus:outline-none focus:ring-2 focus:ring-white text-xs font-bold transition"
      >
        Skip to business directory
      </a>

      {/* Dynamic Technical SEO, Open Graph & Schema.org JSON-LD Manager */}
      <JsonLdManager
        activeBusiness={selectedBusinessForDetails}
        activeCategory={selectedCategory !== 'all' ? selectedCategory : null}
        activeZone={selectedZone !== 'all' ? selectedZone : null}
      />

      {/* 1. Header Navigation Bar */}
      <Header
        onListBusinessClick={() => setIsListBusinessOpen(true)}
        onAboutClick={() => setIsAboutOpen(true)}
        onNoticeboardClick={scrollToNoticeboard}
        onEmergencyClick={() => setIsEmergencyOpen(true)}
        onOpenNotifications={() => setIsNotificationCenterOpen(true)}
        unreadNotificationsCount={unreadNotificationsCount}
      />

      {/* 2. Main Page Container */}
      <main id="main-content" role="main" className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8">
        {/* Top Scenic Hero Showcase featuring the Bypass Roundabout & Integrated Category Grid */}
        <Hero
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onListBusinessClick={() => setIsListBusinessOpen(true)}
          onExploreClick={scrollToDirectory}
          businessCount={businesses.length}
          categories={CATEGORIES}
          selectedCategory={selectedCategory}
          onSelectCategory={(catId) => {
            handleSelectCategory(catId);
            setTimeout(scrollToDirectory, 100);
          }}
          categoryCounts={categoryCounts}
        />

        {/* Monetization Slot & Special Resident Offers Coming Soon Placeholders */}
        <MonetizationPlaceholders
          businessesWithOffers={businessesWithOffers}
          allBusinesses={businesses}
          onViewBusiness={handleViewDetails}
          onClaimListing={() => setIsListBusinessOpen(true)}
          onOpenAdEnquiry={() => setIsAdEnquiryOpen(true)}
        />

        {/* Directory Controls & Filtering Section */}
        <section id="directory-section" className="space-y-4 mb-8">
          {/* Section Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-xl sm:text-2xl font-black text-[#630303] tracking-tight">
                  {selectedCategory === 'all'
                    ? 'All Kahawa West Businesses'
                    : CATEGORIES.find((c) => c.id === selectedCategory)?.name || 'Businesses'}
                </h2>
              </div>
              <p className="text-xs text-stone-500 mt-0.5">
                {selectedZone === 'all' ? 'Across all estate zones' : `Filtered to ${selectedZone}`}
              </p>
            </div>

            {/* Sort & Quick Toggles */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              {/* Housing & Rent Collecting Agents Checkbox Filter */}
              <button
                id="filter-housing-agents-toggle"
                type="button"
                onClick={() => setHousingAgentsOnly(!housingAgentsOnly)}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-2 active:scale-95 cursor-pointer select-none ${
                  housingAgentsOnly
                    ? 'bg-amber-100 border-amber-500 text-amber-950 shadow-2xs'
                    : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                }`}
                title="Filter only Housing & Rent Collecting Agents"
                role="checkbox"
                aria-checked={housingAgentsOnly}
              >
                <input
                  type="checkbox"
                  id="filter-housing-agents-checkbox"
                  checked={housingAgentsOnly}
                  onChange={() => {}}
                  className="w-3.5 h-3.5 rounded text-amber-600 border-stone-300 focus:ring-amber-500 cursor-pointer pointer-events-none"
                  aria-label="Filter only Housing & Rent Collecting Agents"
                />
                <Building className={`w-3.5 h-3.5 ${housingAgentsOnly ? 'text-amber-800' : 'text-stone-400'}`} />
                <span>Housing & Rent Collecting Agents</span>
              </button>

              {/* Verified Filter */}
              <button
                id="filter-verified-toggle"
                type="button"
                onClick={() => setVerifiedOnly(!verifiedOnly)}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-2 active:scale-95 cursor-pointer select-none ${
                  verifiedOnly
                    ? 'bg-emerald-100 border-emerald-600 text-emerald-950 shadow-2xs'
                    : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                }`}
                title="Filter only Verified listings"
                role="checkbox"
                aria-checked={verifiedOnly}
              >
                <input
                  type="checkbox"
                  id="filter-verified-checkbox"
                  checked={verifiedOnly}
                  onChange={() => {}}
                  className="w-3.5 h-3.5 rounded text-emerald-600 border-stone-300 focus:ring-emerald-500 cursor-pointer pointer-events-none"
                  aria-label="Filter only Verified listings"
                />
                <ShieldCheck className={`w-3.5 h-3.5 ${verifiedOnly ? 'text-emerald-700' : 'text-stone-400'}`} />
                <span>Verified</span>
              </button>

              {/* M-Pesa Till Filter */}
              <button
                id="filter-mpesa-toggle"
                type="button"
                onClick={() => setMpesaOnly(!mpesaOnly)}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-2 active:scale-95 cursor-pointer select-none ${
                  mpesaOnly
                    ? 'bg-sky-100 border-sky-600 text-sky-950 shadow-2xs'
                    : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                }`}
                title="Filter only listings with M-Pesa Till"
                role="checkbox"
                aria-checked={mpesaOnly}
              >
                <input
                  type="checkbox"
                  id="filter-mpesa-checkbox"
                  checked={mpesaOnly}
                  onChange={() => {}}
                  className="w-3.5 h-3.5 rounded text-sky-600 border-stone-300 focus:ring-sky-500 cursor-pointer pointer-events-none"
                  aria-label="Filter only listings with M-Pesa Till"
                />
                <CreditCard className={`w-3.5 h-3.5 ${mpesaOnly ? 'text-sky-700' : 'text-stone-400'}`} />
                <span>M-Pesa Till</span>
              </button>

              <SortDropdown sortBy={sortBy} onChange={setSortBy} />
            </div>
          </div>

          {/* Category Filter Horizontal Scroll */}
          <CategoryFilter
            categories={CATEGORIES}
            selectedCategory={selectedCategory}
            onSelectCategory={handleSelectCategory}
            categoryCounts={categoryCounts}
          />

          {/* Estate Zone Filter Horizontal Scroll */}
          <ZoneFilter
            selectedZone={selectedZone}
            onSelectZone={handleSelectZone}
            zoneCounts={zoneCounts}
          />
        </section>

        {/* Business Grid / Listings */}
        {filteredBusinesses.length === 0 ? (
          <EmptyState
            searchQuery={searchQuery}
            selectedCategory={selectedCategory}
            selectedZone={selectedZone}
            isHousingFilterActive={housingAgentsOnly}
            isVerifiedFilterActive={verifiedOnly}
            isMpesaFilterActive={mpesaOnly}
            onReset={handleResetFilters}
            onListBusiness={() => setIsListBusinessOpen(true)}
            onSelectSuggestion={(sug) => setSearchQuery(sug)}
          />
        ) : (
          <div className="mb-16">
            {/* View Mode & Listings Summary Sub-Bar */}
            <div className="flex items-center justify-between gap-3 mb-4 pt-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-stone-800">
                  {filteredBusinesses.length} {filteredBusinesses.length === 1 ? 'Business' : 'Businesses'}
                </span>
                <span className="text-stone-300 hidden xs:inline">•</span>
                <span className="text-[11px] text-stone-500 hidden xs:inline">
                  {mobileViewMode === 'grid' ? 'Grid (4 in view on mobile)' : 'Cards (1 in view)'}
                </span>
              </div>

              {/* View Toggle (Grid ⊞ vs Cards ☰) */}
              <div
                role="group"
                aria-label="Listing view options"
                className="inline-flex items-center p-1 bg-stone-100 rounded-xl border border-stone-200 shadow-2xs"
              >
                <button
                  id="view-mode-grid-btn"
                  type="button"
                  onClick={() => handleSetViewMode('grid')}
                  aria-pressed={mobileViewMode === 'grid'}
                  title="Grid View: 2 columns on mobile, displays ~4 businesses without scrolling"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer select-none ${
                    mobileViewMode === 'grid'
                      ? 'bg-white text-[#630303] shadow-xs border border-stone-200/80'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Grid (4x)</span>
                </button>

                <button
                  id="view-mode-comfort-btn"
                  type="button"
                  onClick={() => handleSetViewMode('comfort')}
                  aria-pressed={mobileViewMode === 'comfort'}
                  title="Large Cards View: 1 business per screen with full description"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer select-none ${
                    mobileViewMode === 'comfort'
                      ? 'bg-white text-[#630303] shadow-xs border border-stone-200/80'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  <Rows3 className="w-3.5 h-3.5" />
                  <span>Cards (1x)</span>
                </button>
              </div>
            </div>

            <div
              className={`grid gap-3 sm:gap-6 ${
                mobileViewMode === 'grid'
                  ? 'grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
              }`}
            >
              {filteredBusinesses.slice(0, visibleBizCount).map((b) => (
                <BusinessCard
                  key={b.id}
                  business={b}
                  onViewDetails={handleViewDetails}
                  onClaim={handleClaim}
                  isCompact={mobileViewMode === 'grid'}
                />
              ))}
            </div>

            {/* Accessible Show More Businesses Pagination for DOM and Mobile LCP */}
            {filteredBusinesses.length > visibleBizCount && (
              <div className="flex flex-col items-center justify-center mt-8 text-center">
                <button
                  id="load-more-businesses-btn"
                  type="button"
                  onClick={() => setVisibleBizCount((prev) => prev + 16)}
                  className="px-6 py-3 rounded-2xl bg-gradient-to-r from-[#630303] to-[#400202] hover:from-[#7D0404] hover:to-[#550303] active:scale-95 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all flex items-center gap-2 cursor-pointer min-h-[44px]"
                  aria-label={`Load more businesses. Currently showing ${visibleBizCount} of ${filteredBusinesses.length}`}
                >
                  <span>Show More Businesses</span>
                  <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full font-semibold">
                    +{Math.min(16, filteredBusinesses.length - visibleBizCount)} more
                  </span>
                </button>
                <p className="text-xs text-stone-600 font-medium mt-2">
                  Showing {visibleBizCount} of {filteredBusinesses.length} verified listings
                </p>
              </div>
            )}
          </div>
        )}

        {/* 3. UNIFIED COMMUNITY SECTION: Community Spotlight + Community Updates below it */}
        <section id="community-hub-section" className="space-y-12 mb-12">
          {/* A. Community Spotlight */}
          <CommunitySpotlight
            stories={stories.filter((s) => !s.status || s.status === 'published' || s.status === 'approved' || (s.status as string) === 'approve')}
            onReadStory={handleReadStory}
            onSubmitStoryClick={() => setIsSubmitStoryOpen(true)}
            onOpenEditorialDesk={() => setIsEditorialReviewOpen(true)}
            pendingCount={pendingCount}
          />

          {/* B. Community Updates (Directly below Community Spotlight) */}
          <CommunityUpdates
            updates={updates.filter((u) => !u.status || u.status === 'published' || u.status === 'approved' || (u.status as string) === 'approve')}
            onPostUpdateClick={() => setIsSubmitUpdateOpen(true)}
          />
        </section>
      </main>

      {/* 4. Footer */}
      <Footer
        onLegalClick={(tab) => setLegalTab(tab)}
        onAboutClick={() => setIsAboutOpen(true)}
        onListBusinessClick={() => setIsListBusinessOpen(true)}
        onInstallClick={() => setIsInstallAppOpen(true)}
      />

      {/* 5. Mobile Fixed Bottom Navigation */}
      <MobileBottomNav
        onSearchClick={scrollToDirectory}
        onZonesClick={() => setIsMobileZoneOpen(true)}
        onListBusinessClick={() => setIsListBusinessOpen(true)}
        onNoticeboardClick={scrollToNoticeboard}
        onShareClick={handleShareKwest}
        onEmergencyClick={() => setIsEmergencyOpen(true)}
      />

      {/* 5b. Floating Share KWEST Action Button */}
      <FloatingShareButton />

      {/* 5c. Floating KWEST TV Nudge Widget */}
      <FloatingKwestTvWidget />

      {/* 6. Mobile Zone Selector Drawer */}
      <MobileZoneDrawer
        isOpen={isMobileZoneOpen}
        onClose={() => setIsMobileZoneOpen(false)}
        selectedZone={selectedZone}
        onSelectZone={(z) => setSelectedZone(z)}
        zoneCounts={zoneCounts}
      />

      {/* 7. Modals & Dialogs (Lazy loaded via Suspense to keep initial JS bundle minimal) */}
      <Suspense fallback={null}>
        {/* Central Editorial Review & Approval Desk Modal */}
        {isEditorialReviewOpen && (
          <EditorialReviewModal
            isOpen={isEditorialReviewOpen}
            onClose={() => setIsEditorialReviewOpen(false)}
            stories={stories}
            updates={updates}
            claims={claims}
            applications={applications}
            businesses={businesses}
            onApproveStory={handleApproveStory}
            onRejectStory={handleRejectStory}
            onDeleteStory={handleDeleteStory}
            onUpdateStoryContent={handleUpdateStoryContent}
            onApproveUpdate={handleApproveUpdate}
            onRejectUpdate={handleRejectUpdate}
            onDeleteUpdate={handleDeleteUpdate}
            onApproveClaim={handleApproveClaim}
            onRejectClaim={handleRejectClaim}
            onDeleteClaim={handleDeleteClaim}
            onApproveApplication={handleApproveApplication}
            onRejectApplication={handleRejectApplication}
            onDeleteApplication={handleDeleteApplication}
            onEditBusiness={handleOpenEditBusiness}
            onToggleVerifyBusiness={handleToggleVerifyBusiness}
            onOpenSubmitModal={() => setIsSubmitStoryOpen(true)}
            onOpenSubmitUpdateModal={() => setIsSubmitUpdateOpen(true)}
            onRefreshCloudData={() => {
              clearFirestoreQuotaCooldown();
              refreshCloudData(true, true);
            }}
            isSyncingCloud={isSyncingCloud}
            lastCloudSyncTime={lastCloudSyncTime}
          />
        )}

        {/* Community Spotlight Story Reader Modal */}
        {selectedStoryForReading && (
          <StoryReaderModal
            story={selectedStoryForReading}
            isOpen={Boolean(selectedStoryForReading)}
            onClose={handleCloseStoryReader}
            onLike={handleLikeStory}
            onDislike={handleDislikeStory}
            onUpdateStory={handleUpdateStoryContent}
          />
        )}

        {/* Submit Community Story Modal */}
        {isSubmitStoryOpen && (
          <SubmitStoryModal
            isOpen={isSubmitStoryOpen}
            onClose={() => setIsSubmitStoryOpen(false)}
            onStorySubmitted={handleStorySubmitted}
          />
        )}

        {/* Submit Community Update Modal */}
        {isSubmitUpdateOpen && (
          <SubmitUpdateModal
            isOpen={isSubmitUpdateOpen}
            onClose={() => setIsSubmitUpdateOpen(false)}
            onUpdateSubmitted={handleUpdateSubmitted}
          />
        )}

        {/* Business Full Detail Modal */}
        {selectedBusinessForDetails && (
          <BusinessDetailModal
            business={selectedBusinessForDetails}
            isOpen={Boolean(selectedBusinessForDetails)}
            onClose={handleCloseDetails}
            onClaimClick={handleClaim}
            onEditClick={handleOpenEditBusiness}
            onLeaveFeedbackClick={(biz) => {
              setBusinessForFeedback(biz);
            }}
          />
        )}

        {/* Edit Business Modal */}
        {isEditBusinessOpen && (
          <EditBusinessModal
            business={selectedBusinessForEdit}
            isOpen={isEditBusinessOpen}
            onClose={() => {
              setIsEditBusinessOpen(false);
              setSelectedBusinessForEdit(null);
            }}
            onBusinessUpdated={handleBusinessUpdated}
            isAdmin={true}
          />
        )}

        {/* Claim & Customize Business Modal */}
        {businessToClaim && (
          <ClaimBusinessModal
            business={businessToClaim}
            isOpen={Boolean(businessToClaim)}
            onClose={() => setBusinessToClaim(null)}
            onClaimSuccess={handleClaimSuccess}
            onClaimSubmitted={handleClaimSubmitted}
          />
        )}

        {/* List New Business Modal */}
        {isListBusinessOpen && (
          <ListYourBusinessModal
            isOpen={isListBusinessOpen}
            onClose={() => setIsListBusinessOpen(false)}
            onBusinessAdded={handleBusinessAdded}
            onApplicationSubmitted={handleApplicationSubmitted}
          />
        )}

        {/* Community Review / Feedback Modal */}
        {businessForFeedback && (
          <CommunityFeedbackModal
            business={businessForFeedback}
            isOpen={Boolean(businessForFeedback)}
            onClose={() => setBusinessForFeedback(null)}
            onFeedbackSubmitted={handleFeedbackSubmitted}
          />
        )}

        {/* Emergency Hotlines Modal */}
        {isEmergencyOpen && (
          <EmergencyModal
            isOpen={isEmergencyOpen}
            onClose={() => setIsEmergencyOpen(false)}
          />
        )}

        {/* About Kahawa West Modal */}
        {isAboutOpen && (
          <AboutModal
            isOpen={isAboutOpen}
            onClose={() => setIsAboutOpen(false)}
          />
        )}

        {/* Legal & Community Guidelines Modal */}
        {legalTab && (
          <LegalModal
            tab={legalTab}
            isOpen={Boolean(legalTab)}
            onClose={() => setLegalTab(null)}
            onSelectTab={(t) => setLegalTab(t)}
          />
        )}

        {/* Ad Space & Sponsorship Enquiry Modal */}
        {isAdEnquiryOpen && (
          <AdEnquiryModal
            isOpen={isAdEnquiryOpen}
            onClose={() => setIsAdEnquiryOpen(false)}
          />
        )}

        {/* PWA Home Screen Install App Modal */}
        {isInstallAppOpen && (
          <InstallAppModal
            isOpen={isInstallAppOpen}
            onClose={() => setIsInstallAppOpen(false)}
          />
        )}

        {/* SEO Sitemap & Robots.txt Webmaster Modal */}
        {isSitemapOpen && (
          <SitemapModal
            isOpen={isSitemapOpen}
            onClose={() => setIsSitemapOpen(false)}
            businesses={businesses}
            stories={stories}
          />
        )}

        {/* Live Notification Center Panel */}
        {isNotificationCenterOpen && (
          <NotificationCenter
            isOpen={isNotificationCenterOpen}
            onClose={() => setIsNotificationCenterOpen(false)}
            updates={updates}
            stories={stories}
            onSelectUpdate={() => {
              setIsNotificationCenterOpen(false);
              const el = document.getElementById('community-updates-section');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            onReadStory={(s) => {
              setIsNotificationCenterOpen(false);
              handleReadStory(s);
            }}
          />
        )}

        {/* Real-time Notification Toast Alert */}
        {activeToastNotification && (
          <NotificationToast
            notification={activeToastNotification}
            onOpenCenter={() => {
              setActiveToastNotification(null);
              setIsNotificationCenterOpen(true);
            }}
            onDismiss={() => setActiveToastNotification(null)}
          />
        )}
      </Suspense>
    </div>
  );
}
