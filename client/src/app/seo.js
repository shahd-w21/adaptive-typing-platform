// Route-level SEO metadata manager for TypeFlow.
// Updates document title, meta description, canonical URL, robots directives,
// Open Graph / Twitter Card tags, and per-route JSON-LD structured data when
// the user navigates across SPA routes or switches between English and Arabic.
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { usePreferences } from '../context/preferences.js';

export const SITE_URL = 'https://typeflowx.vercel.app';
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.png`;
export const DEFAULT_OG_IMAGE_ALT =
  'TypeFlow adaptive touch typing platform with home-row QWERTY keycaps';

const INDEXABLE_ROBOTS =
  'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
const NOINDEX_ROBOTS = 'noindex, nofollow';

/**
 * FAQ entries matching the visible "Questions before you start" section on `/`.
 * Keeping structured data aligned with rendered copy avoids rich-result mismatches.
 */
export const LANDING_FAQ_ENTRIES = {
  en: [
    {
      question: 'Can I practise on my phone?',
      answer:
        'Typing practice is designed for a computer with a physical English QWERTY keyboard. You can browse the website on a phone, but use a computer for a typing session.',
    },
    {
      question: 'Do I need to take a placement test?',
      answer:
        'No. Placement is optional when you first start learning. You can begin with the beginner lessons instead.',
    },
    {
      question: 'Does the Arabic interface include Arabic typing?',
      answer:
        'The interface supports English and Arabic. Typing exercises and the physical keyboard guide remain English.',
    },
    {
      question: 'What does a TypeFlow certificate mean?',
      answer:
        'An Unproctored TypeFlow performance certificate records a qualifying performance under the approved test rules. It is not proof of verified identity or human input.',
    },
  ],
  ar: [
    {
      question: 'هل يمكنني التدرّب على هاتفي؟',
      answer:
        'صُمّم التدريب لحاسوب بلوحة مفاتيح فعلية بتخطيط QWERTY الإنجليزي. يمكنك تصفّح الموقع على الهاتف، لكن استخدم حاسوبًا لجلسات الكتابة.',
    },
    {
      question: 'هل يجب أن أخوض اختبار تحديد المستوى؟',
      answer:
        'لا. اختبار تحديد المستوى اختياري عند بدء التعلّم لأول مرة، ويمكنك البدء بدروس المبتدئين مباشرةً.',
    },
    {
      question: 'هل تشمل الواجهة العربية تمارين كتابة بالعربية؟',
      answer:
        'تدعم الواجهة الإنجليزية والعربية، بينما تبقى تمارين الكتابة ودليل لوحة المفاتيح الفعلية بالإنجليزية.',
    },
    {
      question: 'ماذا تعني شهادة الأداء في TypeFlow؟',
      answer:
        'تسجّل شهادة الأداء غير المراقبة في TypeFlow أداءً مستوفيًا لقواعد الاختبار المعتمدة، وهي ليست إثباتًا لهوية موثّقة أو لإدخال بشري.',
    },
  ],
};

/**
 * Localized metadata for public, indexable pages and notable public auth views.
 */
export const PUBLIC_ROUTE_SEO = {
  '/': {
    canonicalPath: '/',
    robots: INDEXABLE_ROBOTS,
    en: {
      title: 'TypeFlow — Adaptive Touch Typing Practice for QWERTY Keyboards',
      description:
        'Master English touch typing on physical desktop QWERTY keyboards. TypeFlow adapts every drill to your key-level accuracy, latency, and spaced review schedule.',
    },
    ar: {
      title: 'TypeFlow — تعلّم الكتابة باللمس بتدريب تكيّفي للوحات QWERTY',
      description:
        'أتقن الكتابة باللمس بالإنجليزية على لوحة مفاتيح QWERTY الفعلية. يكيّف TypeFlow كل تمرين حسب دقة وسرعة كل مفتاح ومراجعة متباعدة.',
    },
    schemaType: 'landing',
  },
  '/practice': {
    canonicalPath: '/practice',
    robots: INDEXABLE_ROBOTS,
    en: {
      title: 'Free Typing Practice — TypeFlow',
      description:
        'Try live English touch typing practice right in your browser on a desktop QWERTY keyboard. Track WPM and raw accuracy with no account required.',
    },
    ar: {
      title: 'تدريب كتابة مجاني — TypeFlow',
      description:
        'جرّب تدريب الكتابة باللمس بالإنجليزية مباشرةً في المتصفح على لوحة QWERTY فعلية مع قياس السرعة والدقة دون الحاجة لحساب.',
    },
    schemaType: 'practice',
  },
  '/about': {
    canonicalPath: '/about',
    robots: INDEXABLE_ROBOTS,
    en: {
      title: 'About TypeFlow — How Adaptive Touch Typing Works',
      description:
        'Learn why TypeFlow measures every key separately, gates progression on raw accuracy, and replays official sessions server-side for honest typing metrics.',
    },
    ar: {
      title: 'عن TypeFlow — كيف يعمل التدريب التكيّفي للكتابة',
      description:
        'تعرّف على كيف يقيس TypeFlow كل مفتاح على حدة، ويربط التقدّم بالدقة الخام، ويعيد تشغيل الجلسات الرسمية على الخادم لمقاييس صادقة.',
    },
    schemaType: 'about',
  },
  '/privacy': {
    canonicalPath: '/privacy',
    robots: INDEXABLE_ROBOTS,
    en: {
      title: 'Privacy & How It Works — TypeFlow',
      description:
        'Transparent details on how TypeFlow handles keystroke data, server replay scoring, adaptive recommendations, and learner privacy controls.',
    },
    ar: {
      title: 'الخصوصية وآلية العمل — TypeFlow',
      description:
        'تفاصيل شفافة حول كيفية تعامل TypeFlow مع بيانات الضغطات، وإعادة التشغيل على الخادم، والتوصيات التكيّفية، وإعدادات خصوصية المتعلّم.',
    },
    schemaType: 'privacy',
  },
  '/how-it-works': {
    // `/how-it-works` renders the same page as `/privacy`, so canonicalize to `/privacy`
    // to prevent duplicate-content splitting in search indexes.
    canonicalPath: '/privacy',
    robots: INDEXABLE_ROBOTS,
    en: {
      title: 'Privacy & How It Works — TypeFlow',
      description:
        'Transparent details on how TypeFlow handles keystroke data, server replay scoring, adaptive recommendations, and learner privacy controls.',
    },
    ar: {
      title: 'الخصوصية وآلية العمل — TypeFlow',
      description:
        'تفاصيل شفافة حول كيفية تعامل TypeFlow مع بيانات الضغطات، وإعادة التشغيل على الخادم، والتوصيات التكيّفية، وإعدادات خصوصية المتعلّم.',
    },
    schemaType: 'privacy',
  },
  '/login': {
    canonicalPath: '/login',
    robots: NOINDEX_ROBOTS,
    en: {
      title: 'Log In — TypeFlow',
      description:
        'Sign in to your TypeFlow account to resume adaptive typing practice, courses, and spaced key reviews.',
    },
    ar: {
      title: 'تسجيل الدخول — TypeFlow',
      description:
        'سجّل الدخول إلى حسابك في TypeFlow لمتابعة التدريب التكيّفي والدورات والمراجعات المتباعدة.',
    },
  },
  '/register': {
    canonicalPath: '/register',
    robots: NOINDEX_ROBOTS,
    en: {
      title: 'Create Account — TypeFlow',
      description:
        'Create a free TypeFlow account to save key-level typing evidence, unlock guided courses, and track long-term progress.',
    },
    ar: {
      title: 'إنشاء حساب — TypeFlow',
      description:
        'أنشئ حسابًا مجانيًا في TypeFlow لحفظ أدلة دقة وسرعة المفاتيح ومتابعة الدورات والتقدّم.',
    },
  },
  '/forgot-password': {
    canonicalPath: '/forgot-password',
    robots: NOINDEX_ROBOTS,
    en: {
      title: 'Reset Password — TypeFlow',
      description: 'Request a secure password reset link for your TypeFlow account.',
    },
    ar: {
      title: 'إعادة تعيين كلمة المرور — TypeFlow',
      description: 'اطلب رابطًا آمنًا لإعادة تعيين كلمة المرور لحسابك في TypeFlow.',
    },
  },
};

/**
 * Private authenticated/session/admin route patterns excluded from indexing.
 */
const PRIVATE_ROUTE_TITLES = [
  { match: (p) => p === '/dashboard', en: 'Dashboard', ar: 'لوحة التحكم' },
  { match: (p) => p === '/courses', en: 'Course Library', ar: 'مكتبة الدورات' },
  { match: (p) => p === '/my-courses', en: 'My Courses', ar: 'دوراتي' },
  { match: (p) => /^\/courses\/[^/]+\/path$/.test(p), en: 'Course Path', ar: 'مسار الدورة' },
  { match: (p) => /^\/courses\/[^/]+\/lessons\/[^/]+$/.test(p), en: 'Lesson Session', ar: 'جلسة الدرس' },
  { match: (p) => /^\/courses\/[^/]+$/.test(p), en: 'Course Details', ar: 'تفاصيل الدورة' },
  { match: (p) => p.startsWith('/placement'), en: 'Placement Test', ar: 'اختبار تحديد المستوى' },
  { match: (p) => p.startsWith('/review'), en: 'Focused Review', ar: 'مراجعة مركّزة' },
  { match: (p) => p === '/practice/session' || p === '/typing', en: 'Typing Session', ar: 'جلسة كتابة' },
  { match: (p) => p === '/progress', en: 'Progress', ar: 'التقدّم' },
  { match: (p) => p === '/achievements', en: 'Achievements', ar: 'الإنجازات' },
  { match: (p) => p === '/profile', en: 'Profile & Settings', ar: 'الملف الشخصي والإعدادات' },
  { match: (p) => p.startsWith('/admin'), en: 'Admin Console', ar: 'لوحة الإدارة' },
  { match: (p) => p === '/verify-email', en: 'Verify Email', ar: 'تأكيد البريد الإلكتروني' },
  { match: (p) => p === '/reset-password', en: 'Set New Password', ar: 'تعيين كلمة مرور جديدة' },
];

/**
 * Normalize a pathname by removing trailing slashes except for `/`.
 *
 * @param {string} pathname Raw router pathname.
 * @returns {string} Normalized pathname.
 */
export function normalizeSeoPath(pathname) {
  if (!pathname || pathname === '/') {
    return '/';
  }
  return pathname.replace(/\/+$/, '') || '/';
}

/**
 * Resolve title, description, robots directive, canonical URL, and structured
 * data config for a given pathname and interface locale.
 *
 * @param {string} pathname Current route pathname.
 * @param {'en' | 'ar'} [locale='en'] Active UI locale.
 * @returns {object} Resolved SEO metadata bundle.
 */
export function resolveRouteSeo(pathname, locale = 'en') {
  const safeLocale = locale === 'ar' ? 'ar' : 'en';
  const normalizedPath = normalizeSeoPath(pathname);
  const publicEntry = PUBLIC_ROUTE_SEO[normalizedPath];

  if (publicEntry) {
    const copy = publicEntry[safeLocale];
    return {
      title: copy.title,
      description: copy.description,
      robots: publicEntry.robots,
      canonicalUrl: `${SITE_URL}${publicEntry.canonicalPath}`,
      ogType: 'website',
      ogLocale: safeLocale === 'ar' ? 'ar_AR' : 'en_US',
      ogLocaleAlternate: safeLocale === 'ar' ? 'en_US' : 'ar_AR',
      schemaType: publicEntry.schemaType ?? null,
      normalizedPath,
      locale: safeLocale,
    };
  }

  const privateMatch = PRIVATE_ROUTE_TITLES.find((entry) =>
    entry.match(normalizedPath),
  );
  const fallbackTitle = privateMatch
    ? `${privateMatch[safeLocale]} — TypeFlow`
    : safeLocale === 'ar'
      ? 'الصفحة غير موجودة — TypeFlow'
      : 'Page Not Found — TypeFlow';
  const fallbackDescription =
    safeLocale === 'ar'
      ? 'منصة TypeFlow لتعلّم الكتابة باللمس بتدريب تكيّفي.'
      : 'TypeFlow adaptive touch typing learning platform.';

  return {
    title: fallbackTitle,
    description: fallbackDescription,
    robots: NOINDEX_ROBOTS,
    canonicalUrl: `${SITE_URL}${normalizedPath}`,
    ogType: 'website',
    ogLocale: safeLocale === 'ar' ? 'ar_AR' : 'en_US',
    ogLocaleAlternate: safeLocale === 'ar' ? 'en_US' : 'ar_AR',
    schemaType: null,
    normalizedPath,
    locale: safeLocale,
  };
}

/**
 * Build JSON-LD structured data graph for indexable public pages.
 *
 * @param {object} seo Resolved SEO metadata from `resolveRouteSeo`.
 * @returns {object | null} Schema.org `@graph` object, or `null` for non-public pages.
 */
export function buildStructuredData(seo) {
  if (!seo.schemaType) {
    return null;
  }

  const graph = [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: 'TypeFlow',
      url: SITE_URL,
      logo: {
        '@type': 'ImageObject',
        url: `${SITE_URL}/brand/typeflow-logo.png`,
      },
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: 'TypeFlow',
      url: SITE_URL,
      inLanguage: ['en', 'ar'],
      publisher: {
        '@id': `${SITE_URL}/#organization`,
      },
    },
  ];

  if (seo.schemaType === 'landing') {
    graph.push(
      {
        '@type': 'WebApplication',
        '@id': `${SITE_URL}/#app`,
        name: 'TypeFlow',
        url: SITE_URL,
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'Windows, macOS, Linux (Desktop browser with physical QWERTY keyboard)',
        inLanguage: ['en', 'ar'],
        isAccessibleForFree: true,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
        description: seo.description,
      },
      {
        '@type': 'FAQPage',
        '@id': `${SITE_URL}/#faq`,
        mainEntity: LANDING_FAQ_ENTRIES[seo.locale].map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      },
    );
  } else {
    const pageType =
      seo.schemaType === 'about'
        ? 'AboutPage'
        : seo.schemaType === 'privacy'
          ? 'WebPage'
          : 'WebPage';
    const crumbLabel =
      seo.schemaType === 'practice'
        ? seo.locale === 'ar'
          ? 'تدريب مجاني'
          : 'Free Practice'
        : seo.schemaType === 'about'
          ? seo.locale === 'ar'
            ? 'عن TypeFlow'
            : 'About'
          : seo.locale === 'ar'
            ? 'الخصوصية وآلية العمل'
            : 'Privacy & How It Works';

    graph.push(
      {
        '@type': pageType,
        '@id': `${seo.canonicalUrl}#webpage`,
        url: seo.canonicalUrl,
        name: seo.title,
        description: seo.description,
        inLanguage: seo.locale,
        isPartOf: {
          '@id': `${SITE_URL}/#website`,
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'TypeFlow',
            item: SITE_URL,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: crumbLabel,
            item: seo.canonicalUrl,
          },
        ],
      },
    );
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

function upsertMetaTag(selector, attributes) {
  let element = document.head.querySelector(selector);
  if (!element) {
    element = document.createElement('meta');
    document.head.appendChild(element);
  }
  Object.entries(attributes).forEach(([key, value]) => {
    element.setAttribute(key, value);
  });
}

function upsertLinkTag(selector, attributes) {
  let element = document.head.querySelector(selector);
  if (!element) {
    element = document.createElement('link');
    document.head.appendChild(element);
  }
  Object.entries(attributes).forEach(([key, value]) => {
    element.setAttribute(key, value);
  });
}

/**
 * Side-effect-only component that keeps `<head>` SEO tags and JSON-LD in sync
 * with the active route and interface locale.
 */
export function RouteSeo() {
  const { pathname } = useLocation();
  const { uiLocale } = usePreferences();

  useEffect(() => {
    const seo = resolveRouteSeo(pathname, uiLocale);

    document.title = seo.title;

    upsertMetaTag('meta[name="description"]', {
      name: 'description',
      content: seo.description,
    });
    upsertMetaTag('meta[name="robots"]', {
      name: 'robots',
      content: seo.robots,
    });

    upsertLinkTag('link[rel="canonical"]', {
      rel: 'canonical',
      href: seo.canonicalUrl,
    });

    upsertMetaTag('meta[property="og:type"]', {
      property: 'og:type',
      content: seo.ogType,
    });
    upsertMetaTag('meta[property="og:site_name"]', {
      property: 'og:site_name',
      content: 'TypeFlow',
    });
    upsertMetaTag('meta[property="og:title"]', {
      property: 'og:title',
      content: seo.title,
    });
    upsertMetaTag('meta[property="og:description"]', {
      property: 'og:description',
      content: seo.description,
    });
    upsertMetaTag('meta[property="og:url"]', {
      property: 'og:url',
      content: seo.canonicalUrl,
    });
    upsertMetaTag('meta[property="og:locale"]', {
      property: 'og:locale',
      content: seo.ogLocale,
    });
    upsertMetaTag('meta[property="og:locale:alternate"]', {
      property: 'og:locale:alternate',
      content: seo.ogLocaleAlternate,
    });
    upsertMetaTag('meta[property="og:image"]', {
      property: 'og:image',
      content: DEFAULT_OG_IMAGE,
    });
    upsertMetaTag('meta[property="og:image:alt"]', {
      property: 'og:image:alt',
      content: DEFAULT_OG_IMAGE_ALT,
    });

    upsertMetaTag('meta[name="twitter:card"]', {
      name: 'twitter:card',
      content: 'summary_large_image',
    });
    upsertMetaTag('meta[name="twitter:title"]', {
      name: 'twitter:title',
      content: seo.title,
    });
    upsertMetaTag('meta[name="twitter:description"]', {
      name: 'twitter:description',
      content: seo.description,
    });
    upsertMetaTag('meta[name="twitter:image"]', {
      name: 'twitter:image',
      content: DEFAULT_OG_IMAGE,
    });
    upsertMetaTag('meta[name="twitter:image:alt"]', {
      name: 'twitter:image:alt',
      content: DEFAULT_OG_IMAGE_ALT,
    });

    const schemaPayload = buildStructuredData(seo);
    const existingScript = document.head.querySelector(
      'script[type="application/ld+json"][data-typeflow-seo="true"]',
    );

    if (schemaPayload) {
      const script = existingScript ?? document.createElement('script');
      script.setAttribute('type', 'application/ld+json');
      script.setAttribute('data-typeflow-seo', 'true');
      script.textContent = JSON.stringify(schemaPayload);
      if (!existingScript) {
        document.head.appendChild(script);
      }
    } else if (existingScript) {
      existingScript.remove();
    }
  }, [pathname, uiLocale]);

  return null;
}
