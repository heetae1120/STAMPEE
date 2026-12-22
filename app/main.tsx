import {loadView} from './components/loadView';
import { StrictMode, Suspense, useEffect, useRef, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { match, useLocation } from './router';
import { Layout } from './components/Layout';
import { Loader, ToastProvider } from './components/ui';

type Page = ComponentType<{ params: Record<string, string> }>;
const page = (load: () => Promise<{ default: Page }>) => loadView(load);

export const ROUTES: [string, Page][] = [
  ['/', page(() => import('./pages/Home'))],
  ['/about', page(() => import('./pages/About'))],
  ['/how-it-works', page(() => import('./pages/HowItWorks'))],
  ['/explore', page(() => import('./pages/Explore'))],
  ...(__HOSTED__ ? [] : [
  ['/experiences', page(() => import('./pages/Experiences'))],
  ['/experiences/:slug', page(() => import('./pages/ExperienceDetail'))],
  ['/rewards', page(() => import('./pages/Rewards'))],
  ['/rewards/:slug', page(() => import('./pages/RewardDetail'))],
  ] as [string, Page][]),
  ['/brands', page(() => import('./pages/Brands'))],
  ['/policies',page(()=>import('./compliance/Policies'))],
  ['/faq', page(() => import('./pages/Faq'))],
  ...(__HOSTED__ ? [] : [
  ['/login', page(() => import('./pages/Login'))],
  ['/my', page(() => import('./pages/my/MyHome'))],
  ['/my/profile', page(() => import('./pages/my/Profile'))],
  ['/my/stickerbook', page(() => import('./pages/my/StickerbookPage'))],
  ['/my/stamps', page(() => import('./pages/my/Stamps'))],
  ['/my/experiences', page(() => import('./pages/my/MyExperiences'))],
  ['/my/reviews', page(() => import('./pages/my/MyReviews'))],
  ['/my/redemptions', page(() => import('./pages/my/Redemptions'))],
  ['/admin', page(() => import('./pages/admin/Admin'))],
  ] as [string, Page][]),
];
declare const __STAMPY_PHASE02__: boolean;
// The design-system preview is a development tool: only the local build routes it.
if (!__HOSTED__ && __STAMPY_PHASE02__) ROUTES.push(['/styleguide', page(() => import('./pages/Styleguide'))]);
const NotFound = page(() => import('./pages/NotFound'));
const LocalOperations = __STAMPY_PHASE02__ ? page(() => import('./phase02/Operations')) : null;

const Checkout = __HOSTED__ ? page(() => import('./commerce/Orders')) : null;
const BusinessPortal = __STAMPY_PHASE02__ ? page(() => import('./business/Portal')) : null;

type Hosted = {Gate: typeof import('./auth/Gate').default; Measurement: typeof import('./Measurement').default};
function App({services}:{services?:Hosted}){
  const {path}=useLocation();
  if(!services)return <Routes/>;
  const {Gate,Measurement}=services;
  return <Suspense fallback={<Loader/>}><Gate key={path}><Routes/></Gate><Measurement/></Suspense>;
}
function Routes() {
  const { path } = useLocation();
  const first = useRef(true);
  let Comp: Page = NotFound;
  if(Checkout && path.startsWith('/checkout/'))Comp=Checkout;
  let params: Record<string, string> = {};
  for (const [pattern, C] of ROUTES) {
    const m = match(pattern, path);
    if (m) { Comp = C; params = m; break; }
  }
  if (__STAMPY_PHASE02__ && LocalOperations && document.querySelector('meta[name="stampy-phase02"]')
    && ((!__HOSTED__ && path === '/campaign-ops') || /^\/(admin|experiences|login|my|rewards)(\/|$)/.test(path))) {
    // Local mode: reward shop and redemptions come from the development server, never from the demo store.
    Comp = LocalOperations;
  }
  useEffect(() => {
    // Move focus to the new page for keyboard and screen-reader users.
    if (first.current) { first.current = false; return; }
    document.getElementById('main')?.focus({ preventScroll: true });
  }, [path]);
  if (__STAMPY_PHASE02__ && BusinessPortal && document.querySelector('meta[name="stampy-phase02"]') && /^\/business(?:\/|$)/.test(path)) {
    return <Suspense fallback={<Loader />}><BusinessPortal params={{}} /></Suspense>;
  }
  return (
    <Layout>
      <Suspense fallback={<Loader />}>
        <Comp key={path} params={params} />
      </Suspense>
    </Layout>
  );
}

if (__HOSTED__) {
  // Do not send raw exceptions, paths, form values or URLs to third parties.
  for (const event of ['error', 'unhandledrejection']) {
    window.addEventListener(event, () => console.error(JSON.stringify({ scope: 'web', event })));
  }
}

export function mount(services?:Hosted) {
  const root = document.getElementById('root')!;
  root.removeAttribute('aria-busy');
  createRoot(root).render(<StrictMode><ToastProvider><App services={services}/></ToastProvider></StrictMode>);
}
if (!__HOSTED__) mount();
