import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import * as signalR from '@microsoft/signalr';
import api from './api';
import { scanDocumentImage, generateDigitalDocFile, extractPhotoFromDocument } from './documentUtils';
import {
  User, HeartPulse, Building2, ChevronDown, ChevronUp, ChevronRight,
  LogOut, Plus, Trash2, Edit, Users, Phone, Search, Settings, Bell,
  ArrowLeft, Copy, Check, Home, UserCheck, Briefcase, LayoutGrid,
  FileText, CreditCard, BookOpen, X, Upload, ShieldCheck,
  Eye, EyeOff, PauseCircle, PlayCircle, AlertTriangle, Clock, Filter, ArrowUpDown, Key,
  Car, Fingerprint
} from 'lucide-react';

// ফোনের নেটিভ অ্যাপ (Capacitor) কি না তা নির্ণয় করা
const isNativeApp = () => Boolean(window.Capacitor?.isNativePlatform?.());

// অ্যাডমিনের তৈরি করা ইউজারনেম ও পাসওয়ার্ড লোকাল ভল্টে সংরক্ষণের হেল্পার
const CRED_STORAGE_KEY = 'employee_portal_saved_creds';

const getSavedCredentialsMap = () => {
  try {
    return JSON.parse(localStorage.getItem(CRED_STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
};

const saveEmployeeCredential = (key, username, password) => {
  if (!key || !username || !password || password === 'unchanged') return;
  const map = getSavedCredentialsMap();
  map[String(key)] = { username, password };
  localStorage.setItem(CRED_STORAGE_KEY, JSON.stringify(map));
};

// তারিখ ফরম্যাট করার হেল্পার (DD/MM/YYYY)
const formatDate = (iso) => {
  if (!iso) return '-';
  const d = iso.split('T')[0];
  const parts = d.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : d;
};

// ছবির লিংক থেকে http:// ডোমেইন বাদ দিয়ে রিলেটিভ পাথ (/uploads/...) তৈরি করার হেল্পার
const resolveImageUrl = (url) => {
  if (!url) return '';
  if (url.startsWith('data:') || url.startsWith('blob:')) return url;
  let clean = url.replace(/\\/g, '/').replace(/^https?:\/\/[^/]+/i, '');
  if (!clean.startsWith('/')) clean = '/' + clean;
  return clean;
};

// আজকের তারিখ থেকে নির্দিষ্ট দিন যোগ করার হেল্পার (YYYY-MM-DD)
const addDaysToToday = (days) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().split('T')[0];
};

// ইউজারের অ্যাক্সেস স্ট্যাটাস (Active, Expiring Soon, On Hold, Expired) নির্ণয় করা
const getAccessStatus = (emp) => {
  const isOnHold = emp.user?.isOnHold ?? false;
  const expiryIso = emp.user?.accessExpiryDate;

  let daysLeft = null;
  if (expiryIso) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const expDate = new Date(expiryIso.split('T')[0] + 'T00:00:00');
    daysLeft = Math.ceil((expDate - today) / (1000 * 60 * 60 * 24));
  }

  if (isOnHold) {
    return { code: 'hold', label: 'On Hold', daysLeft };
  }
  if (daysLeft !== null && daysLeft < 0) {
    return { code: 'expired', label: 'Expired', daysLeft };
  }
  if (daysLeft !== null && daysLeft <= 30) {
    return {
      code: 'expiring',
      label: daysLeft === 0 ? 'Expires Today' : `Expires in ${daysLeft}d`,
      daysLeft
    };
  }
  return { code: 'active', label: 'Active', daysLeft };
};

export default function App() {
  const [role, setRole] = useState(localStorage.getItem('role'));
  const [username, setUsername] = useState(localStorage.getItem('username'));

  // লগআউট ফাংশন
  const handleLogout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('role');
    localStorage.removeItem('username');
    setRole(null);
    setUsername(null);
  }, []);

  if (role === 'Admin') {
    return <AdminDashboard username={username} onLogout={handleLogout} />;
  }

  if (role === 'Employee') {
    return <EmployeeAppShell username={username} onLogout={handleLogout} />;
  }

  return (
    <HomePage
      onLoginSuccess={(data) => {
        localStorage.setItem('token', data.token);
        localStorage.setItem('role', data.role);
        localStorage.setItem('username', data.username);
        setRole(data.role);
        setUsername(data.username);
      }}
    />
  );
}

/* ==================== ১. লগইন-পূর্ব হোমপেজ ==================== */
function HomePage({ onLoginSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const native = isNativeApp();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/Auth/login', { username, password });
      onLoginSuccess(res.data);
    } catch (err) {
      const msg = typeof err.response?.data === 'string'
        ? err.response.data
        : 'Invalid username or password.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col font-sans text-white bg-[#121212]"
      style={{ paddingBottom: native ? 'max(env(safe-area-inset-bottom), 48px)' : undefined }}
    >
      {/* টপ ন্যাভবার */}
      <nav
        className="bg-[#055D37] shadow-sm sticky top-0 z-50 border-b border-white/10"
        style={{ paddingTop: native ? 'max(env(safe-area-inset-top), 32px)' : undefined }}
      >
        <div className="max-w-6xl mx-auto px-4 py-3 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <TopBrandLogos light />
            <span className="font-bold text-xl text-white">Absher</span>
          </div>
        </div>
      </nav>

      {/* হিরো সেকশন ও লগইন কার্ড */}
      <section className="bg-gradient-to-b from-[#055D37] via-[#093A25] to-[#121212] text-white py-12 px-4 flex-1 flex items-center">
        <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-10 items-center w-full">
          <div>
            <span className="bg-white/15 text-[#A6E3C6] text-xs px-3 py-1 rounded-full uppercase tracking-wider">
              Digital Services Platform
            </span>
            <h1 className="text-3xl md:text-5xl font-bold mt-4 leading-tight">
              Access Your Digital Documents & Profile
            </h1>
            <p className="text-gray-300 mt-4 text-sm md:text-base">
              View your Resident ID, Passport, Personal Details, Sponsor, and Health Insurance anytime.
            </p>
          </div>

          <div className="bg-[#242424] border border-[#363636] text-white rounded-2xl shadow-2xl p-6 md:p-8 max-w-md w-full mx-auto">
            <h2 className="text-xl font-bold text-[#A6E3C6] mb-1">Log in</h2>
            <p className="text-xs text-gray-400 mb-5">Enter your Username / ID & Password</p>

            {error && (
              <div className="bg-red-950/70 text-red-300 text-sm p-3 rounded-lg mb-4 border border-red-800">
                {error}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-200 mb-1">Username / ID</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. admin or emp101"
                  className="w-full bg-[#1A1A1A] border border-[#3A3A3A] text-white placeholder-gray-500 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#A6E3C6]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-200 mb-1">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-[#1A1A1A] border border-[#3A3A3A] text-white placeholder-gray-500 rounded-lg px-3 py-2.5 pe-10 focus:outline-none focus:ring-2 focus:ring-[#A6E3C6]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 end-3 flex items-center text-gray-400 hover:text-[#A6E3C6]"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#06623B] hover:bg-[#087A4A] text-white font-semibold py-2.5 rounded-lg transition"
              >
                {loading ? 'Logging in...' : 'Log In'}
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* ফুটার */}
      <footer className="bg-[#181818] border-t border-[#2A2A2A] text-gray-400 py-5 px-4">
        <div className="max-w-6xl mx-auto flex justify-between items-center text-xs">
          <span>© 2026 Absher Portal</span>
          <span className="flex items-center gap-1 text-[#A6E3C6]"><Phone size={13} /> Support</span>
        </div>
      </footer>
    </div>
  );
}

/* ==================== ২. এমপ্লয়ী ড্যাশবোর্ড (Absher Dark Theme + Quick Access + Android Back) ==================== */
function EmployeeAppShell({ username, onLogout }) {
  const [profile, setProfile] = useState(null);
  const [docLoading, setDocLoading] = useState(true);
  const [screen, setScreen] = useState('home'); // home | profile | passport | residentId | personalDetails
  const [activeNav, setActiveNav] = useState('Home');
  const [fullScreenImage, setFullScreenImage] = useState(null);
  const [copiedText, setCopiedText] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  const native = isNativeApp();
  const profileRef = useRef(null);
  profileRef.current = profile;

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 2500);
  }, []);

  // ফোনের ব্যাক বাটন সাপোর্টসহ নেভিগেশন ফাংশন
  const navigateTo = useCallback((nextScreen) => {
    setScreen((prevScreen) => {
      if (prevScreen !== nextScreen) {
        window.history.pushState({ screen: nextScreen }, '');
      }
      return nextScreen;
    });
    if (nextScreen === 'home') {
      setActiveNav('Home');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // ফুল-স্ক্রিন ছবি ওপেন (ব্যাক বাটনে ছবি বন্ধ হবে)
  const openFullScreenImage = useCallback((imgUrl) => {
    window.history.pushState({ screen, fullScreen: true }, '');
    setFullScreenImage(imgUrl);
  }, [screen]);

  const closeFullScreenImage = useCallback(() => {
    if (window.history.state?.fullScreen) {
      window.history.back();
    } else {
      setFullScreenImage(null);
    }
  }, []);

  // ওপরের UI ব্যাক বাটন ক্লিক হ্যান্ডলার
  const goBack = useCallback((fallbackScreen = 'home') => {
    if (window.history.state?.screen && window.history.state.screen !== 'home') {
      window.history.back();
    } else {
      setScreen(fallbackScreen);
      if (fallbackScreen === 'home') setActiveNav('Home');
    }
  }, []);

  // ফোনের হার্ডওয়্যার / জেসচার ব্যাক বাটন লিসেনার
  useEffect(() => {
    window.history.replaceState({ screen: 'home' }, '');

    const handlePopState = (event) => {
      const state = event.state;
      if (!state?.fullScreen) {
        setFullScreenImage(null);
      }
      const targetScreen = state?.screen || 'home';
      setScreen(targetScreen);
      if (targetScreen === 'home') {
        setActiveNav('Home');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // ব্যাকগ্রাউন্ডে প্রোফাইল ডাটা ফেচ করা
  const fetchProfile = useCallback(async (silent = false) => {
    try {
      const res = await api.get('/Employees/my-profile');
      setProfile(res.data);
      if (silent) {
        showToast('Profile updated live');
      }
    } catch (err) {
      const status = err.response?.status;
      if (status === 401 || status === 403 || status === 404) {
        if (status === 403 && typeof err.response?.data === 'string') {
          alert(err.response.data);
        }
        onLogout();
      } else if (!silent) {
        setProfile(null);
      }
    } finally {
      if (!silent) {
        setTimeout(() => setDocLoading(false), 400);
      }
    }
  }, [onLogout, showToast]);

  useEffect(() => {
    fetchProfile(false);
  }, [fetchProfile]);

  // SignalR রিয়েল-টাইম কানেকশন
  useEffect(() => {
    const baseUrl = (api.defaults.baseURL || '').replace(/\/api\/?$/, '');
    const hubUrl = `${baseUrl}/hubs/portal`;

    const connection = new signalR.HubConnectionBuilder()
      .withUrl(hubUrl, { withCredentials: false })
      .withAutomaticReconnect()
      .build();

    connection.on('ProfileUpdated', (updatedUserId) => {
      if (!profileRef.current || profileRef.current.userId === updatedUserId) {
        fetchProfile(true);
      }
    });

    connection.start().catch((err) => console.warn('SignalR connection error:', err));

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchProfile(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      connection.stop();
    };
  }, [fetchProfile]);

  const copyToClipboard = (text) => {
    if (!text || text === '-') return;
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    setTimeout(() => setCopiedText(''), 1500);
  };

  const empName = (profile?.fullName || username || '').toUpperCase();
  const idNumber = profile?.residentIdNumber || '-';

  const sidebarItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'profile', label: 'My Profile', icon: User },
    { id: 'passport', label: 'My Passport', icon: BookOpen },
    { id: 'residentId', label: 'My Resident ID', icon: CreditCard },
    { id: 'personalDetails', label: 'Personal Details', icon: FileText },
  ];

  return (
    <div className="min-h-screen bg-[#121212] text-white flex flex-col md:flex-row font-sans select-none">
      {toastMessage && (
        <div
          className="fixed left-1/2 -translate-x-1/2 bg-[#094A2D] border border-[#A6E3C6]/40 text-white text-xs font-semibold px-4 py-2 rounded-full shadow-lg z-50 whitespace-nowrap"
          style={{ top: native ? 'max(env(safe-area-inset-top), 40px)' : '16px' }}
        >
          {toastMessage}
        </div>
      )}

      {/* -------- ডেক্সটপ সাইডবার (Dark Theme) -------- */}
      <aside className="hidden md:flex md:flex-col w-64 bg-[#1A1A1A] border-r border-[#2C2C2C] min-h-screen sticky top-0 h-screen shrink-0">
        <div className="p-5 border-b border-[#2C2C2C] flex items-center gap-3 bg-[#055D37]">
          <TopBrandLogos light />
          <span className="font-bold text-white text-lg">Absher</span>
        </div>

        <div className="p-4 flex-1 space-y-1.5">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = screen === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigateTo(item.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition ${
                  active
                    ? 'bg-[#094A2D] text-[#A6E3C6] font-semibold'
                    : 'text-gray-300 hover:bg-[#262626]'
                }`}
              >
                <Icon size={19} />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="p-4 border-t border-[#2C2C2C]">
          <button
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 bg-red-950/60 text-red-300 border border-red-900 hover:bg-red-900/60 py-2.5 rounded-xl text-sm font-semibold transition"
          >
            <LogOut size={17} /> Logout
          </button>
        </div>
      </aside>

      {/* -------- মেইন কন্টেন্ট এরিয়া -------- */}
      <div className="flex-1 flex flex-col min-h-screen pb-24 md:pb-8 bg-[#121212]">
        {screen === 'home' && (
          <>
            {/* টপ সবুজ হেডার */}
            <header
              className="bg-[#055D37] px-4 md:px-8 pt-3 pb-3 flex items-center justify-between sticky top-0 z-30"
              style={{ paddingTop: native ? 'max(env(safe-area-inset-top), 34px)' : undefined }}
            >
              <div className="md:hidden">
                <TopBrandLogos light />
              </div>
              <h1 className="hidden md:block text-xl font-bold text-white">Home</h1>

              <div className="flex items-center gap-2 text-[#A6E3C6]">
                <button
                  type="button"
                  onClick={() => navigateTo('personalDetails')}
                  className="p-2 rounded-full active:bg-white/10 touch-manipulation"
                  title="Search Details"
                >
                  <Search size={22} strokeWidth={1.9} />
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('profile')}
                  className="p-2 rounded-full active:bg-white/10 touch-manipulation"
                  title="Profile Settings"
                >
                  <Settings size={22} strokeWidth={1.9} />
                </button>
                <button
                  type="button"
                  onClick={() => fetchProfile(true)}
                  className="p-2 rounded-full active:bg-white/10 touch-manipulation"
                  title="Refresh Profile"
                >
                  <Bell size={22} strokeWidth={1.9} />
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  title="Logout"
                  className="text-red-300 md:hidden p-2 rounded-full active:bg-white/10 touch-manipulation"
                >
                  <LogOut size={20} />
                </button>
              </div>
            </header>

            {/* প্রোফাইল কার্ড + সার্ভে + ডিজিটাল ডকুমেন্টস */}
            <div className="relative">
              {/* উপরের অর্ধেক সবুজ ব্যাকড্রপ (স্ক্রিনশটের মতো কার্ডের পেছনে) */}
              <div className="absolute top-0 left-0 right-0 h-16 bg-[#055D37] pointer-events-none" />

              <div className="relative z-10 w-full max-w-5xl mx-auto px-4 md:px-8 pt-2 pb-6 space-y-5">
                {/* ইউজার প্রোফাইল কার্ড */}
                <div
                  onClick={() => navigateTo('profile')}
                  className="bg-[#2B2B2B] border border-[#3A3A3A] rounded-2xl p-4 shadow-lg flex items-center gap-4 cursor-pointer active:scale-[0.99] transition touch-manipulation"
                >
                  <Avatar photoUrl={profile?.photoUrl} size="w-14 h-16" />
                  <div className="flex-1 min-w-0">
                    <h2 className="font-bold text-white text-[19px] tracking-wide leading-snug truncate">
                      {empName}
                    </h2>
                    <p className="text-gray-300 text-sm mt-1">ID No.: {idNumber}</p>
                  </div>
                  <ChevronRight className="text-gray-400 shrink-0" size={20} />
                </div>

                {/* সার্ভে কার্ড (ডার্ক ফরেস্ট গ্রিন) */}
                <div className="bg-[#0B4F30] rounded-2xl p-4 flex items-start gap-3.5 shadow-md">
                  <div className="bg-[#A6E3C6] text-[#0B4F30] p-2.5 rounded-xl shrink-0 mt-0.5">
                    <FileText size={20} strokeWidth={2} />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-white text-[17px]">Take a Quick Survey</h3>
                    <p className="text-sm text-gray-200/90 mt-1.5 leading-relaxed">
                      Share your experience with Absher to help us improve.
                    </p>
                    <div className="text-right mt-4">
                      <button
                        type="button"
                        onClick={() => showToast('Thank you! Survey feature coming soon.')}
                        className="text-[#A6E3C6] font-semibold text-sm hover:underline py-1 px-2"
                      >
                        Start Survey
                      </button>
                    </div>
                  </div>
                </div>

                {/* মাই ডিজিটাল ডকুমেন্টস */}
                <div className="pt-1">
                  <h3 className="font-bold text-white text-[21px] mb-3.5">My Digital Documents</h3>

                  {docLoading ? (
                    <div className="bg-[#242424] border border-[#343434] rounded-2xl h-56 flex flex-col items-center justify-center shadow-sm">
                      <AbsherBarcodeLogo large light />
                      <span className="text-xs text-gray-400 mt-3">Loading...</span>
                    </div>
                  ) : profile?.digitalDocImageUrl ? (
                    <div
                      onClick={() => openFullScreenImage(resolveImageUrl(profile.digitalDocImageUrl))}
                      className="rounded-2xl overflow-hidden shadow-xl border border-[#363636] bg-[#1E1E1E] cursor-pointer active:scale-[0.98] transition"
                    >
                      <img
                        src={resolveImageUrl(profile.digitalDocImageUrl)}
                        alt="Digital Document"
                        className="w-full h-56 md:h-72 object-cover"
                      />
                    </div>
                  ) : (
                    <div className="bg-[#242424] rounded-2xl p-10 text-center text-gray-400 text-sm border border-dashed border-[#3D3D3D]">
                      No Digital Document image uploaded.
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* My Digital Documents-এর ঠিক নিচে Quick Access সেকশন (সবুজ ব্যাকগ্রাউন্ড) */}
            <section className="relative bg-[#06623B] px-4 md:px-8 pt-6 pb-10 overflow-hidden">
              {/* টপ-বাম পাশে হালকা ডেকোরেটিভ প্যাটার্ন */}
              <div className="absolute top-0 left-0 opacity-15 pointer-events-none select-none">
                <AbsherDecorativePattern />
              </div>

              <div className="relative z-10 w-full max-w-5xl mx-auto space-y-4">
                <h3 className="font-bold text-white text-[22px] tracking-tight">Quick Access</h3>

                {/* ১. My Vehicles (ফুল-উইডথ কার্ড) */}
                <button
                  type="button"
                  onClick={() => showToast('My Vehicles: No registered vehicles found.')}
                  className="w-full bg-[#2A2A2A] hover:bg-[#323232] rounded-2xl p-5 flex items-start gap-4 text-left shadow-md active:scale-[0.99] transition touch-manipulation"
                >
                  <div className="text-[#A6E3C6] shrink-0 mt-1">
                    <Car size={34} strokeWidth={1.6} />
                  </div>
                  <div>
                    <div className="font-bold text-white text-[17px]">My Vehicles</div>
                    <p className="text-sm text-gray-300 mt-1.5 leading-relaxed">
                      View details, renew documents, report accidents, and much more.
                    </p>
                  </div>
                </button>

                {/* ২. মাঝের ৪টি কার্ড (২x২ গ্রিড) */}
                <div className="grid grid-cols-2 gap-3.5">
                  <button
                    type="button"
                    onClick={() => showToast('Authentication Services opened.')}
                    className="bg-[#2A2A2A] hover:bg-[#323232] rounded-2xl p-5 text-left flex flex-col justify-between min-h-[145px] shadow-md active:scale-[0.98] transition touch-manipulation"
                  >
                    <div className="text-[#A6E3C6]">
                      <Fingerprint size={36} strokeWidth={1.5} />
                    </div>
                    <div className="font-semibold text-white text-[16px] leading-snug mt-4">
                      Authentication Services
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateTo('passport')}
                    className="bg-[#2A2A2A] hover:bg-[#323232] rounded-2xl p-5 text-left flex flex-col justify-between min-h-[145px] shadow-md active:scale-[0.98] transition touch-manipulation"
                  >
                    <div className="text-[#A6E3C6]">
                      <TravelMapIcon />
                    </div>
                    <div className="font-semibold text-white text-[16px] leading-snug mt-4">
                      Absher Travel
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => showToast('Report Minor Accident service.')}
                    className="bg-[#2A2A2A] hover:bg-[#323232] rounded-2xl p-5 text-left flex flex-col justify-between min-h-[145px] shadow-md active:scale-[0.98] transition touch-manipulation"
                  >
                    <div className="text-[#A6E3C6]">
                      <MinorAccidentIcon />
                    </div>
                    <div className="font-semibold text-white text-[16px] leading-snug mt-4">
                      Report Minor Accident
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateTo('profile')}
                    className="bg-[#2A2A2A] hover:bg-[#323232] rounded-2xl p-5 text-left flex flex-col justify-between min-h-[145px] shadow-md active:scale-[0.98] transition touch-manipulation"
                  >
                    <div className="text-[#A6E3C6]">
                      <ResidentPhotoIcon />
                    </div>
                    <div className="font-semibold text-white text-[16px] leading-snug mt-4">
                      Update Resident Photo
                    </div>
                  </button>
                </div>

                {/* ৩. My Weapons (ফুল-উইডথ কার্ড) */}
                <button
                  type="button"
                  onClick={() => showToast('My Weapons: No carry permits found.')}
                  className="w-full bg-[#2A2A2A] hover:bg-[#323232] rounded-2xl p-5 flex items-start gap-4 text-left shadow-md active:scale-[0.99] transition touch-manipulation"
                >
                  <div className="text-[#A6E3C6] shrink-0 mt-1">
                    <WeaponIcon />
                  </div>
                  <div>
                    <div className="font-bold text-white text-[17px]">My Weapons</div>
                    <p className="text-sm text-gray-300 mt-1.5 leading-relaxed">
                      View weapons details, issue and view carry permits
                    </p>
                  </div>
                </button>
              </div>
            </section>

            {/* ফ্লোটিং চ্যাট বাটন (মিন্ট গ্রিন) */}
            <button
              type="button"
              onClick={() => showToast('Absher Assistant: Contact your administrator for help.')}
              style={{ bottom: native ? 'calc(max(env(safe-area-inset-bottom), 50px) + 74px)' : undefined }}
              className="fixed bottom-20 right-4 md:bottom-6 md:right-6 w-14 h-14 bg-[#A6E3C6] text-[#121212] rounded-full shadow-2xl flex items-center justify-center hover:bg-[#8EDAB6] z-30 touch-manipulation"
            >
              <AssistantChatIcon />
            </button>
          </>
        )}

        {/* -------- My Profile স্ক্রিন (Dark Theme) -------- */}
        {screen === 'profile' && (
          <>
            <SubHeader title="My Profile" onBack={() => goBack('home')} />
            <div className="w-full max-w-4xl mx-auto p-4 md:p-8 grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-5">
                <div className="bg-[#242424] border border-[#343434] rounded-2xl p-6 shadow-md text-center mt-8 md:mt-0 relative">
                  <div className="-mt-14 md:mt-0 mb-3 flex justify-center">
                    <Avatar photoUrl={profile?.photoUrl} size="w-20 h-24 shadow-md border-2 border-[#3E3E3E]" />
                  </div>
                  <h2 className="font-bold text-white text-lg tracking-wide">{empName}</h2>
                  <div className="flex items-center justify-center gap-1.5 text-sm text-gray-400 mt-1">
                    <span>ID No. {idNumber}</span>
                    {idNumber !== '-' && (
                      <button type="button" onClick={() => copyToClipboard(idNumber)} className="text-[#A6E3C6] p-1">
                        {copiedText === idNumber ? <Check size={15} /> : <Copy size={15} />}
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('personalDetails')}
                    className="mt-4 text-[#A6E3C6] font-semibold text-sm inline-flex items-center gap-1 hover:underline py-1.5 px-3 rounded-lg active:bg-white/5 touch-manipulation"
                  >
                    My Personal Details <ChevronRight size={16} />
                  </button>
                </div>
              </div>

              <div className="md:col-span-7 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => navigateTo('passport')}
                    className="bg-[#242424] border border-[#343434] rounded-2xl p-5 shadow-md text-left space-y-4 active:scale-[0.98] transition touch-manipulation"
                  >
                    <BookOpen className="text-[#A6E3C6]" size={26} strokeWidth={1.7} />
                    <div className="font-medium text-white text-sm">My Passport</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('residentId')}
                    className="bg-[#242424] border border-[#343434] rounded-2xl p-5 shadow-md text-left space-y-4 active:scale-[0.98] transition touch-manipulation"
                  >
                    <CreditCard className="text-[#A6E3C6]" size={26} strokeWidth={1.7} />
                    <div className="font-medium text-white text-sm">My Resident ID</div>
                  </button>
                </div>

                <div className="bg-[#242424] border border-[#343434] rounded-2xl shadow-md divide-y divide-[#343434]">
                  <button
                    type="button"
                    onClick={() => showToast('No active Visa records found.')}
                    className="w-full p-4 flex items-center justify-between text-gray-200 active:bg-white/5 touch-manipulation"
                  >
                    <div className="flex items-center gap-3.5">
                      <FileText className="text-[#A6E3C6]" size={22} strokeWidth={1.7} />
                      <span className="text-sm font-medium">My Visa</span>
                    </div>
                    <ChevronRight className="text-gray-500" size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => showToast('No Driving License records found.')}
                    className="w-full p-4 flex items-center justify-between text-gray-200 active:bg-white/5 touch-manipulation"
                  >
                    <div className="flex items-center gap-3.5">
                      <CreditCard className="text-[#A6E3C6]" size={22} strokeWidth={1.7} />
                      <span className="text-sm font-medium">My Driving License</span>
                    </div>
                    <ChevronRight className="text-gray-500" size={18} />
                  </button>
                </div>

                <div className="bg-gradient-to-r from-[#055D37] via-[#077245] to-[#1D8C5C] rounded-2xl p-5 text-white flex justify-end items-center shadow-md">
                  <span className="bg-black/25 backdrop-blur-xs px-4 py-1.5 rounded-full text-xs font-semibold text-[#E8FFF4]">
                    {profile?.travelStatus === 'Outside' ? 'Outside Kingdom' : 'Inside Kingdom'}
                  </span>
                </div>
              </div>
            </div>
          </>
        )}

        {/* -------- My Passport স্ক্রিন (Dark Theme) -------- */}
        {screen === 'passport' && (
          <>
            <SubHeader title="My Passport" onBack={() => goBack('profile')} />
            <div className="w-full max-w-3xl mx-auto p-4 md:p-8 space-y-4">
              <div className="bg-[#242424] border border-[#343434] rounded-2xl p-4 shadow-md">
                <div className="text-xs text-gray-400">Amount deposit</div>
                <div className="font-semibold text-white mt-1 text-sm">
                  {profile?.passportDeposit || 'SAR 0.00'}
                </div>
              </div>

              <div className="bg-[#242424] border border-[#343434] rounded-2xl p-5 shadow-md space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-[#343434]">
                  <BookOpen className="text-[#A6E3C6]" size={24} strokeWidth={1.7} />
                  <h3 className="font-bold text-white text-base">
                    {profile?.passportType ? `${profile.passportType} Passport` : 'Normal Passport'}
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <DetailItem
                    label="Passport Number"
                    value={profile?.passportNumber || '-'}
                    copyable={!!profile?.passportNumber}
                    copied={copiedText === profile?.passportNumber}
                    onCopy={() => copyToClipboard(profile?.passportNumber)}
                  />
                  <DetailItem label="Type" value={profile?.passportType || '-'} />
                  <DetailItem label="Issuing Date" value={formatDate(profile?.passportIssueDate)} />
                  <DetailItem label="Expiry Date" value={formatDate(profile?.passportExpiryDate)} />
                  <DetailItem label="Issuing City" value={profile?.passportIssueCity || '-'} />
                  <DetailItem label="Status" value={profile?.passportStatus || '-'} />
                </div>

                {profile?.passportImageUrl && (
                  <div className="pt-3 border-t border-[#343434]">
                    <div className="text-xs font-semibold text-gray-300 mb-2">Passport Image</div>
                    <img
                      src={resolveImageUrl(profile.passportImageUrl)}
                      alt="Passport"
                      onClick={() => openFullScreenImage(resolveImageUrl(profile.passportImageUrl))}
                      className="w-full max-w-md h-48 object-cover rounded-xl border border-[#3A3A3A] cursor-pointer"
                    />
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* -------- My Resident ID স্ক্রিন (Dark Theme) -------- */}
        {screen === 'residentId' && (
          <>
            <SubHeader title="My Resident ID" onBack={() => goBack('profile')} />
            <div className="w-full max-w-3xl mx-auto p-4 md:p-8">
              <div className="bg-[#242424] border border-[#343434] rounded-2xl p-5 shadow-md space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-[#343434]">
                  <CreditCard className="text-[#A6E3C6]" size={24} strokeWidth={1.7} />
                  <h3 className="font-bold text-white text-base">My Resident ID</h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <DetailItem
                    label="Resident ID Number"
                    value={profile?.residentIdNumber || '-'}
                    copyable={!!profile?.residentIdNumber}
                    copied={copiedText === profile?.residentIdNumber}
                    onCopy={() => copyToClipboard(profile?.residentIdNumber)}
                  />
                  <DetailItem label="ID Version" value={profile?.residentIdVersion ?? 1} />
                  <DetailItem label="Issuing Date" value={formatDate(profile?.residentIdIssueDate)} />
                  <DetailItem label="Expiry Date" value={formatDate(profile?.residentIdExpiryDate)} />
                </div>
              </div>
            </div>
          </>
        )}

        {/* -------- Personal Details স্ক্রিন (Dark Theme) -------- */}
        {screen === 'personalDetails' && (
          <PersonalDetailsScreen profile={profile} onBack={() => goBack('profile')} />
        )}
      </div>

      {/* মোবাইল বটম ন্যাভিগেশন (ডার্ক গ্রে বার) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 bg-[#262626] border-t border-[#383838] px-2 pt-2 flex justify-around items-center z-40 shadow-[0_-2px_12px_rgba(0,0,0,0.45)]"
        style={{ paddingBottom: native ? 'max(env(safe-area-inset-bottom), 50px)' : '10px' }}
      >
        {[
          { id: 'Home', label: 'Home', icon: Home },
          { id: 'Services', label: 'Services', icon: UserCheck },
          { id: 'Family', label: 'Family', icon: Users },
          { id: 'Workers', label: 'Workers', icon: Briefcase },
          { id: 'Other', label: 'Other', icon: LayoutGrid },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveNav(item.id);
                if (item.id === 'Home') {
                  navigateTo('home');
                } else if (item.id === 'Services') {
                  navigateTo('profile');
                } else if (item.id === 'Other') {
                  navigateTo('personalDetails');
                } else {
                  showToast(`${item.label} section coming soon.`);
                }
              }}
              className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl active:bg-white/10 touch-manipulation ${
                active ? 'text-[#A6E3C6]' : 'text-gray-400'
              }`}
            >
              <Icon size={21} strokeWidth={active ? 2.3 : 1.7} />
              <span className={`text-[11px] font-medium ${active ? 'text-white' : 'text-gray-400'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* ফুল-স্ক্রিন ইমেজ ভিউয়ার */}
      {fullScreenImage && (
        <div
          className="fixed inset-0 bg-[#0A0A0A]/95 z-50 flex items-center justify-center p-4"
          style={{
            paddingTop: native ? 'max(env(safe-area-inset-top), 40px)' : '16px',
            paddingBottom: native ? 'max(env(safe-area-inset-bottom), 54px)' : '16px'
          }}
        >
          <button
            type="button"
            onClick={closeFullScreenImage}
            style={{ top: native ? 'max(env(safe-area-inset-top), 40px)' : '20px' }}
            className="absolute right-5 text-white p-2.5 rounded-full bg-white/15 hover:bg-white/25 z-50 touch-manipulation"
          >
            <X size={26} />
          </button>
          <img
            src={resolveImageUrl(fullScreenImage)}
            alt="Full Document"
            className="max-w-full max-h-[80vh] rounded-xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}

/* ==================== ব্র্যান্ড লোগো ও কাস্টম আইকনসমূহ ==================== */
function TopBrandLogos({ light = false }) {
  return (
    <div className="flex items-center gap-3">
      <AbsherBarcodeLogo light={light} />
      <div
        className={`w-9 h-9 rounded-full border-2 flex items-center justify-center ${
          light
            ? 'border-white/90 text-white bg-white/10'
            : 'border-[#006B43] text-[#006B43] bg-[#E8F5EE]'
        }`}
      >
        <ShieldCheck size={19} strokeWidth={2} />
      </div>
    </div>
  );
}

function AbsherBarcodeLogo({ large = false, light = false }) {
  const fill = light ? '#FFFFFF' : '#008248';
  const sizeClass = large ? 'h-12 w-12' : 'h-8 w-8';
  return (
    <svg viewBox="0 0 64 76" className={sizeClass} fill="none" aria-label="Absher Logo">
      {/* ৬টি ভার্টিক্যাল বার ও ডট (Absher স্টাইল) */}
      <rect x="6" y="24" width="6.5" height="44" rx="3" fill={fill} />
      <circle cx="20.5" cy="18" r="3.4" fill={fill} />
      <rect x="17.2" y="24" width="6.5" height="33" rx="3" fill={fill} />
      <circle cx="31.5" cy="18" r="3.4" fill={fill} />
      <rect x="28.2" y="24" width="6.5" height="33" rx="3" fill={fill} />
      <circle cx="42.5" cy="18" r="3.4" fill={fill} />
      <rect x="39.2" y="24" width="6.5" height="33" rx="3" fill={fill} />
      <rect x="49.5" y="16" width="6.5" height="41" rx="3" fill={fill} />
      <circle cx="52.7" cy="63" r="3.4" fill={fill} />
      <path d="M58.5 7.5C58.5 4.5 61 2 64 2V9.5H58.5V7.5Z" fill={fill} />
    </svg>
  );
}

function AbsherDecorativePattern() {
  return (
    <svg width="240" height="72" viewBox="0 0 240 72" fill="none">
      <g stroke="#A6E3C6" strokeWidth="1.5">
        <rect x="8" y="-12" width="12" height="58" rx="4" />
        <rect x="30" y="-12" width="12" height="44" rx="4" />
        <rect x="52" y="-12" width="12" height="64" rx="4" />
        <rect x="74" y="-12" width="12" height="48" rx="4" />
        <rect x="96" y="-12" width="12" height="60" rx="4" />
        <rect x="118" y="-12" width="12" height="42" rx="4" />
        <rect x="140" y="-12" width="12" height="54" rx="4" />
        <rect x="162" y="-12" width="12" height="38" rx="4" />
      </g>
    </svg>
  );
}

function TravelMapIcon() {
  return (
    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="3 7 9 4 15 7 21 4 21 18 15 21 9 18 3 21 3 7" />
      <line x1="9" y1="4" x2="9" y2="18" />
      <line x1="15" y1="7" x2="15" y2="21" />
      <circle cx="10.5" cy="9.5" r="2.2" fill="#2A2A2A" />
    </svg>
  );
}

function MinorAccidentIcon() {
  return (
    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 14l1.5-4.5A2 2 0 0 1 6.4 8h4.2" />
      <path d="M2 14h10v4H2z" />
      <circle cx="5" cy="18" r="1.5" />
      <rect x="13" y="5" width="8" height="13" rx="1.5" />
      <line x1="15.5" y1="9" x2="18.5" y2="9" />
      <line x1="15.5" y1="12" x2="18.5" y2="12" />
      <line x1="15.5" y1="15" x2="17.5" y2="15" />
    </svg>
  );
}

function ResidentPhotoIcon() {
  return (
    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="7" y="6" width="13" height="14" rx="2" />
      <path d="M4 16V5a2 2 0 0 1 2-2h9" />
      <circle cx="13.5" cy="11.5" r="2.2" />
      <path d="M10 17.5c.8-1.7 2.1-2.5 3.5-2.5s2.7.8 3.5 2.5" />
    </svg>
  );
}

function WeaponIcon() {
  return (
    <svg width="36" height="36" viewBox="0 0 28 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 7h20a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-7l-1.5 2H11l-2 6H4.5l1.8-7.5H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z" />
      <path d="M11 12.5h3.5l-.8 2.5H10.5" />
    </svg>
  );
}

function AssistantChatIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12v3a2 2 0 0 1-2 2H8l-4 4V6a2 2 0 0 1 2-2h8" />
      <circle cx="9.5" cy="10.5" r="0.7" fill="currentColor" />
      <circle cx="12.5" cy="10.5" r="0.7" fill="currentColor" />
      <circle cx="15.5" cy="10.5" r="0.7" fill="currentColor" />
      <path d="M19 3v4M17 5h4" />
    </svg>
  );
}

function Avatar({ photoUrl, size = 'w-12 h-12' }) {
  const src = resolveImageUrl(photoUrl);
  return src ? (
    <img src={src} alt="User" className={`${size} rounded-xl object-cover border border-[#444]`} />
  ) : (
    <div className={`${size} rounded-xl bg-[#094A2D] text-[#A6E3C6] flex items-center justify-center`}>
      <User size={26} />
    </div>
  );
}

function SubHeader({ title, onBack }) {
  const native = isNativeApp();
  return (
    <header
      className="bg-[#181818] border-b border-[#2C2C2C] px-4 py-3 flex items-center gap-2 sticky top-0 z-30"
      style={{ paddingTop: native ? 'max(env(safe-area-inset-top), 34px)' : undefined }}
    >
      <button
        type="button"
        onClick={onBack}
        aria-label="Go Back"
        className="text-[#A6E3C6] p-2.5 -ml-2 rounded-full hover:bg-white/10 active:bg-white/15 transition touch-manipulation flex items-center justify-center"
      >
        <ArrowLeft size={24} strokeWidth={2.3} />
      </button>
      <h1 className="font-semibold text-white text-[18px]">{title}</h1>
    </header>
  );
}

function DetailItem({ label, value, copyable, copied, onCopy }) {
  return (
    <div className="flex justify-between items-center">
      <div>
        <div className="text-xs font-semibold text-gray-400">{label}</div>
        <div className="text-sm text-white mt-0.5">{value}</div>
      </div>
      {copyable && (
        <button type="button" onClick={onCopy} className="text-[#A6E3C6] p-2 hover:bg-white/10 rounded-lg touch-manipulation">
          {copied ? <Check size={17} /> : <Copy size={17} />}
        </button>
      )}
    </div>
  );
}

function PersonalDetailsScreen({ profile, onBack }) {
  const [open, setOpen] = useState('personal');
  const toggle = (sec) => setOpen(open === sec ? '' : sec);

  return (
    <>
      <SubHeader title="My Personal Details" onBack={onBack} />
      <div className="w-full max-w-3xl mx-auto p-4 md:p-8 space-y-3">
        <AccordionCard
          title="Personal Details"
          isOpen={open === 'personal'}
          onToggle={() => toggle('personal')}
          icon={<Avatar photoUrl={profile?.photoUrl} size="w-9 h-9" />}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <DetailItem label="Name" value={profile?.fullName || '-'} />
            <DetailItem label="Birth City" value={profile?.birthCity || '-'} />
            <DetailItem label="Birth Country/Region" value={profile?.birthCountry || '-'} />
            <DetailItem label="Date of Birth" value={formatDate(profile?.dateOfBirth)} />
            <DetailItem label="Marital Status" value={profile?.maritalStatus || '-'} />
            <DetailItem label="No. of sponsorship transfers" value={profile?.sponsorshipTransfers ?? 0} />
            <DetailItem label="Religion" value={profile?.religion || '-'} />
            <DetailItem label="Work Permit" value={profile?.workPermit ? 'Yes' : 'No'} />
            <DetailItem label="Biometrics Collected" value={profile?.biometricsCollected ? 'Yes' : 'No'} />
            <DetailItem label="Travel Status" value={profile?.travelStatus || 'Inside'} />
          </div>
        </AccordionCard>

        <AccordionCard
          title="Sponsor Details"
          isOpen={open === 'sponsor'}
          onToggle={() => toggle('sponsor')}
          icon={<User className="text-[#A6E3C6]" size={20} />}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <DetailItem label="Sponsor Name" value={profile?.sponsor?.sponsorName || '-'} />
            <DetailItem label="Sponsor Code" value={profile?.sponsor?.sponsorCode || '-'} />
            <DetailItem label="Contact Phone" value={profile?.sponsor?.contactPhone || '-'} />
          </div>
        </AccordionCard>

        <AccordionCard
          title="Health Insurance"
          isOpen={open === 'insurance'}
          onToggle={() => toggle('insurance')}
          icon={<HeartPulse className="text-[#A6E3C6]" size={20} />}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <DetailItem label="Provider" value={profile?.insurance?.providerName || '-'} />
            <DetailItem label="Policy Number" value={profile?.insurance?.policyNumber || '-'} />
            <DetailItem label="Issuing Date" value={formatDate(profile?.insurance?.issuingDate)} />
            <DetailItem label="Expiry Date" value={formatDate(profile?.insurance?.expiryDate)} />
            <DetailItem label="Blood Type" value={profile?.bloodType || '-'} />
          </div>
        </AccordionCard>

        <AccordionCard
          title="Hajj Details"
          isOpen={open === 'hajj'}
          onToggle={() => toggle('hajj')}
          icon={<Building2 className="text-[#A6E3C6]" size={20} />}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <DetailItem label="Permit Status" value={profile?.hajjDetail?.permitStatus || '-'} />
            <DetailItem label="Eligible" value={profile?.hajjDetail?.isEligible ? 'Yes' : 'No'} />
            <DetailItem label="Last Hajj Year" value={profile?.hajjDetail?.lastHajjYear || '-'} />
          </div>
        </AccordionCard>
      </div>
    </>
  );
}

function AccordionCard({ title, icon, isOpen, onToggle, children }) {
  return (
    <div className="bg-[#242424] border border-[#343434] rounded-2xl shadow-md overflow-hidden">
      <button type="button" onClick={onToggle} className="w-full px-4 py-4 flex items-center justify-between text-left touch-manipulation">
        <div className="flex items-center gap-3">
          {icon}
          <span className="font-semibold text-white text-sm">{title}</span>
        </div>
        {isOpen ? <ChevronUp className="text-gray-400" size={18} /> : <ChevronDown className="text-gray-400" size={18} />}
      </button>
      {isOpen && <div className="px-5 pb-5 pt-3 border-t border-[#343434] space-y-3">{children}</div>}
    </div>
  );
}

/* ==================== ৩. অ্যাডমিন ড্যাশবোর্ড ==================== */
const emptyForm = {
  username: '', password: '', fullName: '', photoUrl: '',
  isOnHold: false, accessExpiryDate: '',
  birthCity: '', birthCountry: 'Bangladesh', dateOfBirth: '', maritalStatus: 'SINGLE',
  sponsorshipTransfers: 0, religion: 'Islam', bloodType: '',
  workPermit: true, biometricsCollected: true, travelStatus: 'Inside',

  digitalDocImageUrl: '', residentIdNumber: '', residentIdIssueDate: '', residentIdExpiryDate: '',

  passportImageUrl: '', passportNumber: '', passportType: 'Normal',
  passportIssueDate: '', passportExpiryDate: '', passportIssueCity: '',
  passportStatus: 'Active', passportDeposit: 'SAR 0.00',

  sponsorName: '', sponsorCode: '', sponsorPhone: '',
  insuranceProvider: '', policyNumber: '', insuranceClass: '',
  insuranceIssueDate: '', insuranceExpiry: '',
  hajjPermitStatus: '', hajjEligible: false, lastHajjYear: ''
};

function AdminDashboard({ username, onLogout }) {
  const [employees, setEmployees] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [showEmpPassword, setShowEmpPassword] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [uploadingField, setUploadingField] = useState('');
  const [scanning, setScanning] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const [savedCreds, setSavedCreds] = useState(getSavedCredentialsMap);
  const [visiblePasswords, setVisiblePasswords] = useState({});
  const [copiedCredKey, setCopiedCredKey] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const native = isNativeApp();

  const loadEmployees = async () => {
    const res = await api.get('/Employees');
    const list = res.data || [];
    setEmployees(list);

    const currentMap = getSavedCredentialsMap();
    let changed = false;
    list.forEach((emp) => {
      const uName = emp.user?.username || emp.username;
      if (uName && currentMap[`user:${uName}`] && !currentMap[String(emp.employeeId)]) {
        currentMap[String(emp.employeeId)] = currentMap[`user:${uName}`];
        changed = true;
      }
    });
    if (changed) {
      localStorage.setItem(CRED_STORAGE_KEY, JSON.stringify(currentMap));
    }
    setSavedCreds(currentMap);
  };

  useEffect(() => { loadEmployees(); }, []);

  useEffect(() => {
    const handlePopState = () => {
      if (showForm) {
        setShowForm(false);
        setEditingId(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [showForm]);

  const openFormWithHistory = () => {
    window.history.pushState({ adminForm: true }, '');
    setShowForm(true);
  };

  const getEmployeeCredentials = useCallback((emp) => {
    const apiUsername = emp.user?.username || emp.username || '';
    const byId = savedCreds[String(emp.employeeId)];
    const byUser = apiUsername ? savedCreds[`user:${apiUsername}`] : null;
    const record = byId || byUser || {};
    return {
      username: apiUsername || record.username || '-',
      password: emp.user?.plainPassword || emp.plainPassword || record.password || ''
    };
  }, [savedCreds]);

  const copyCredentialText = (key, text) => {
    if (!text || text === '-') return;
    navigator.clipboard.writeText(text);
    setCopiedCredKey(key);
    setTimeout(() => setCopiedCredKey(''), 1500);
  };

  const togglePasswordVisibility = (empId) => {
    setVisiblePasswords((prev) => ({ ...prev, [empId]: !prev[empId] }));
  };

  const stats = useMemo(() => {
    let active = 0;
    let expiring = 0;
    let hold = 0;
    let expired = 0;

    employees.forEach((emp) => {
      const st = getAccessStatus(emp);
      if (st.code === 'hold') hold++;
      else if (st.code === 'expired') expired++;
      else if (st.code === 'expiring') {
        active++;
        expiring++;
      } else {
        active++;
      }
    });

    return { total: employees.length, active, expiring, hold, expired };
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = employees.filter((emp) => {
      const cred = getEmployeeCredentials(emp);
      const matchesQuery =
        !q ||
        (emp.fullName || '').toLowerCase().includes(q) ||
        (emp.residentIdNumber || '').toLowerCase().includes(q) ||
        (emp.passportNumber || '').toLowerCase().includes(q) ||
        (cred.username || '').toLowerCase().includes(q);

      if (!matchesQuery) return false;

      const st = getAccessStatus(emp);
      if (statusFilter === 'active') return st.code === 'active' || st.code === 'expiring';
      if (statusFilter === 'expiring') return st.code === 'expiring';
      if (statusFilter === 'hold') return st.code === 'hold';
      if (statusFilter === 'expired') return st.code === 'expired';
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'name_asc') return (a.fullName || '').localeCompare(b.fullName || '');
      if (sortBy === 'name_desc') return (b.fullName || '').localeCompare(a.fullName || '');
      if (sortBy === 'resident_id') return (a.residentIdNumber || '').localeCompare(b.residentIdNumber || '');
      if (sortBy === 'expiry_asc') {
        const da = a.user?.accessExpiryDate ? new Date(a.user.accessExpiryDate).getTime() : Number.MAX_SAFE_INTEGER;
        const db = b.user?.accessExpiryDate ? new Date(b.user.accessExpiryDate).getTime() : Number.MAX_SAFE_INTEGER;
        return da - db;
      }
      return b.employeeId - a.employeeId;
    });
  }, [employees, searchQuery, statusFilter, sortBy, getEmployeeCredentials]);

  const handleToggleHold = async (emp) => {
    try {
      await api.patch(`/Employees/${emp.employeeId}/toggle-hold`);
      loadEmployees();
    } catch {
      alert('Failed to update hold status.');
    }
  };

  const handleImageUpload = async (e, fieldName) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploadingField(fieldName);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post('/Employees/upload', formData);
      setForm((prev) => ({ ...prev, [fieldName]: resolveImageUrl(res.data.url) }));

      if (fieldName === 'digitalDocImageUrl') {
        const croppedPhotoFile = await extractPhotoFromDocument(file);
        const photoFormData = new FormData();
        photoFormData.append('file', croppedPhotoFile);
        const photoRes = await api.post('/Employees/upload', photoFormData);
        setForm((prev) => ({ ...prev, photoUrl: resolveImageUrl(photoRes.data.url) }));
      }

      if (fieldName === 'digitalDocImageUrl' || fieldName === 'passportImageUrl') {
        setScanning(true);
        const docType = fieldName === 'digitalDocImageUrl' ? 'digitalDoc' : 'passport';
        const scannedData = await scanDocumentImage(file, docType);

        if (Object.keys(scannedData).length > 0) {
          setForm((prev) => ({ ...prev, ...scannedData }));
        }
        setScanning(false);
      }
    } catch (err) {
      console.error('Upload error:', err);
      alert(`Upload failed: ${err.response?.data || err.message}`);
      setScanning(false);
    } finally {
      setUploadingField('');
    }
  };

  const handleRegenerateDocument = async () => {
    setUploadingField('digitalDocImageUrl');
    try {
      const newFile = await generateDigitalDocFile(form);
      const formData = new FormData();
      formData.append('file', newFile);
      const res = await api.post('/Employees/upload', formData);
      setForm((prev) => ({ ...prev, digitalDocImageUrl: resolveImageUrl(res.data.url) }));
      alert('New Digital Document generated & updated in preview!');
    } catch {
      alert('Failed to generate document.');
    } finally {
      setUploadingField('');
    }
  };

  const startEdit = (emp) => {
    const cred = getEmployeeCredentials(emp);
    setEditingId(emp.employeeId);
    setForm({
      username: cred.username !== '-' ? cred.username : '',
      password: '',
      fullName: emp.fullName || '',
      photoUrl: resolveImageUrl(emp.photoUrl || ''),
      isOnHold: emp.user?.isOnHold ?? false,
      accessExpiryDate: emp.user?.accessExpiryDate ? emp.user.accessExpiryDate.split('T')[0] : '',
      birthCity: emp.birthCity || '',
      birthCountry: emp.birthCountry || '',
      dateOfBirth: emp.dateOfBirth ? emp.dateOfBirth.split('T')[0] : '',
      maritalStatus: emp.maritalStatus || '',
      sponsorshipTransfers: emp.sponsorshipTransfers ?? 0,
      religion: emp.religion || '',
      bloodType: emp.bloodType || '',
      workPermit: !!emp.workPermit,
      biometricsCollected: !!emp.biometricsCollected,
      travelStatus: emp.travelStatus || 'Inside',

      digitalDocImageUrl: resolveImageUrl(emp.digitalDocImageUrl || ''),
      residentIdNumber: emp.residentIdNumber || '',
      residentIdIssueDate: emp.residentIdIssueDate ? emp.residentIdIssueDate.split('T')[0] : '',
      residentIdExpiryDate: emp.residentIdExpiryDate ? emp.residentIdExpiryDate.split('T')[0] : '',

      passportImageUrl: resolveImageUrl(emp.passportImageUrl || ''),
      passportNumber: emp.passportNumber || '',
      passportType: emp.passportType || 'Normal',
      passportIssueDate: emp.passportIssueDate ? emp.passportIssueDate.split('T')[0] : '',
      passportExpiryDate: emp.passportExpiryDate ? emp.passportExpiryDate.split('T')[0] : '',
      passportIssueCity: emp.passportIssueCity || '',
      passportStatus: emp.passportStatus || '',
      passportDeposit: emp.passportDeposit || 'SAR 0.00',

      sponsorName: emp.sponsor?.sponsorName || '',
      sponsorCode: emp.sponsor?.sponsorCode || '',
      sponsorPhone: emp.sponsor?.contactPhone || '',
      insuranceProvider: emp.insurance?.providerName || '',
      policyNumber: emp.insurance?.policyNumber || '',
      insuranceClass: emp.insurance?.insuranceClass || '',
      insuranceIssueDate: emp.insurance?.issuingDate ? emp.insurance.issuingDate.split('T')[0] : '',
      insuranceExpiry: emp.insurance?.expiryDate ? emp.insurance.expiryDate.split('T')[0] : '',
      hajjPermitStatus: emp.hajjDetail?.permitStatus || '',
      hajjEligible: !!emp.hajjDetail?.isEligible,
      lastHajjYear: emp.hajjDetail?.lastHajjYear || ''
    });
    openFormWithHistory();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const cleanUsername = form.username.trim();
      const cleanPassword = form.password.trim();

      if (editingId) {
        const existingEmp = employees.find((item) => item.employeeId === editingId);
        const existingUsername = existingEmp?.user?.username || existingEmp?.username || '';

        const payload = {
          ...form,
          username: cleanUsername && cleanUsername !== existingUsername ? cleanUsername : 'unchanged',
          password: cleanPassword ? cleanPassword : 'unchanged',
          accessExpiryDate: form.accessExpiryDate || null,
          sponsorshipTransfers: Number(form.sponsorshipTransfers) || 0,
          lastHajjYear: form.lastHajjYear ? Number(form.lastHajjYear) : null,
          dateOfBirth: form.dateOfBirth || null,
          residentIdIssueDate: form.residentIdIssueDate || null,
          residentIdExpiryDate: form.residentIdExpiryDate || null,
          passportIssueDate: form.passportIssueDate || null,
          passportExpiryDate: form.passportExpiryDate || null,
          insuranceIssueDate: form.insuranceIssueDate || null,
          insuranceExpiry: form.insuranceExpiry || null,
        };

        await api.put(`/Employees/${editingId}`, payload);

        const finalUsername = cleanUsername || existingUsername;
        if (cleanPassword && finalUsername) {
          saveEmployeeCredential(editingId, finalUsername, cleanPassword);
          saveEmployeeCredential(`user:${finalUsername}`, finalUsername, cleanPassword);
        } else if (finalUsername) {
          const prevCred = getEmployeeCredentials(existingEmp);
          if (prevCred.password) {
            saveEmployeeCredential(editingId, finalUsername, prevCred.password);
            saveEmployeeCredential(`user:${finalUsername}`, finalUsername, prevCred.password);
          }
        }

        alert('Employee details updated successfully!');
      } else {
        const payload = {
          ...form,
          username: cleanUsername,
          password: cleanPassword,
          accessExpiryDate: form.accessExpiryDate || null,
          sponsorshipTransfers: Number(form.sponsorshipTransfers) || 0,
          lastHajjYear: form.lastHajjYear ? Number(form.lastHajjYear) : null,
          dateOfBirth: form.dateOfBirth || null,
          residentIdIssueDate: form.residentIdIssueDate || null,
          residentIdExpiryDate: form.residentIdExpiryDate || null,
          passportIssueDate: form.passportIssueDate || null,
          passportExpiryDate: form.passportExpiryDate || null,
          insuranceIssueDate: form.insuranceIssueDate || null,
          insuranceExpiry: form.insuranceExpiry || null,
        };

        const res = await api.post('/Employees', payload);
        if (res.data?.employeeId) {
          saveEmployeeCredential(res.data.employeeId, cleanUsername, cleanPassword);
        }
        saveEmployeeCredential(`user:${cleanUsername}`, cleanUsername, cleanPassword);

        alert('New employee added successfully! (ID Version: 1 auto-saved)');
      }

      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm);
      loadEmployees();
    } catch (err) {
      const data = err.response?.data;
      const msg = typeof data === 'string' && data.trim()
        ? data
        : data?.errors
          ? Object.values(data.errors).flat().join('\n')
          : data?.title || 'Failed to save employee.';
      alert(msg);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this employee?')) return;
    await api.delete(`/Employees/${id}`);
    loadEmployees();
  };

  const editingEmployee = editingId ? employees.find((e) => e.employeeId === editingId) : null;
  const editingSavedCred = editingEmployee ? getEmployeeCredentials(editingEmployee) : null;

  return (
    <div
      className="min-h-screen bg-[#F5F6F7] text-gray-800 pb-24"
      style={{ paddingBottom: native ? 'max(env(safe-area-inset-bottom), 64px)' : undefined }}
    >
      {/* অ্যাডমিন ন্যাভবার */}
      <nav
        className="bg-[#055D37] text-white px-6 py-4 flex justify-between items-center shadow sticky top-0 z-30"
        style={{ paddingTop: native ? 'max(env(safe-area-inset-top), 34px)' : undefined }}
      >
        <div className="flex items-center gap-2 font-bold text-lg">
          <Users size={22} /> Admin Panel ({username})
        </div>
        <button onClick={onLogout} className="flex items-center gap-1 bg-white/15 px-3 py-1.5 rounded-lg text-sm hover:bg-white/25">
          <LogOut size={16} /> Logout
        </button>
      </nav>

      <div className="max-w-6xl mx-auto p-6">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-5">
          <h2 className="text-2xl font-bold text-gray-800">All Employees ({stats.total})</h2>
          <button
            onClick={() => {
              if (showForm) {
                setShowForm(false);
                setEditingId(null);
              } else {
                setEditingId(null);
                setForm(emptyForm);
                openFormWithHistory();
              }
            }}
            className="bg-[#055D37] hover:bg-[#04492B] text-white px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-medium"
          >
            <Plus size={18} /> {showForm ? 'Close Form' : 'Add New Employee'}
          </button>
        </div>

        {/* স্ট্যাটাস সামারি কার্ড */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-6">
          <button
            onClick={() => setStatusFilter('all')}
            className={`p-3.5 rounded-xl border text-left transition ${
              statusFilter === 'all' ? 'bg-gray-800 text-white border-gray-800' : 'bg-white text-gray-700 border-gray-200 hover:border-gray-400'
            }`}
          >
            <div className="text-xs opacity-80">Total Users</div>
            <div className="text-xl font-bold mt-0.5">{stats.total}</div>
          </button>

          <button
            onClick={() => setStatusFilter('active')}
            className={`p-3.5 rounded-xl border text-left transition ${
              statusFilter === 'active' ? 'bg-[#055D37] text-white border-[#055D37]' : 'bg-white text-[#055D37] border-emerald-200 hover:border-[#055D37]'
            }`}
          >
            <div className="text-xs font-medium">Active Users</div>
            <div className="text-xl font-bold mt-0.5">{stats.active}</div>
          </button>

          <button
            onClick={() => setStatusFilter('expiring')}
            className={`p-3.5 rounded-xl border text-left transition ${
              statusFilter === 'expiring' ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-amber-700 border-amber-200 hover:border-amber-500'
            }`}
          >
            <div className="text-xs font-medium flex items-center gap-1">
              <AlertTriangle size={13} /> Expiring (≤30d)
            </div>
            <div className="text-xl font-bold mt-0.5">{stats.expiring}</div>
          </button>

          <button
            onClick={() => setStatusFilter('hold')}
            className={`p-3.5 rounded-xl border text-left transition ${
              statusFilter === 'hold' ? 'bg-orange-600 text-white border-orange-600' : 'bg-white text-orange-700 border-orange-200 hover:border-orange-500'
            }`}
          >
            <div className="text-xs font-medium flex items-center gap-1">
              <PauseCircle size={13} /> On Hold
            </div>
            <div className="text-xl font-bold mt-0.5">{stats.hold}</div>
          </button>

          <button
            onClick={() => setStatusFilter('expired')}
            className={`p-3.5 rounded-xl border text-left transition ${
              statusFilter === 'expired' ? 'bg-red-600 text-white border-red-600' : 'bg-white text-red-600 border-red-200 hover:border-red-500'
            }`}
          >
            <div className="text-xs font-medium">Expired</div>
            <div className="text-xl font-bold mt-0.5">{stats.expired}</div>
          </button>
        </div>

        {/* এমপ্লয়ী অ্যাড/এডিট ফর্ম */}
        {showForm && (
          <form onSubmit={handleSubmit} autoComplete="off" className="bg-white p-6 rounded-xl shadow-md mb-8 space-y-6">
            <div>
              <h3 className="font-bold text-[#055D37] border-b pb-2 mb-4">1. Pictures Upload (Employee, Digital Doc, Passport)</h3>
              <div className="grid md:grid-cols-3 gap-4">
                <ImageUploadBox
                  label="Employee Picture (Auto-cropped from Doc)"
                  imageUrl={form.photoUrl}
                  uploading={uploadingField === 'photoUrl'}
                  onChange={(e) => handleImageUpload(e, 'photoUrl')}
                />
                <ImageUploadBox
                  label="Digital Document Picture"
                  imageUrl={form.digitalDocImageUrl}
                  uploading={uploadingField === 'digitalDocImageUrl'}
                  onChange={(e) => handleImageUpload(e, 'digitalDocImageUrl')}
                />
                <ImageUploadBox
                  label="Passport Picture"
                  imageUrl={form.passportImageUrl}
                  uploading={uploadingField === 'passportImageUrl'}
                  onChange={(e) => handleImageUpload(e, 'passportImageUrl')}
                />
              </div>

              {scanning && (
                <div className="mt-3 text-xs font-semibold text-[#055D37] bg-[#DDF0E6] px-4 py-2 rounded-lg">
                  Scanning document & auto-filling details... Please wait.
                </div>
              )}

              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={handleRegenerateDocument}
                  disabled={uploadingField === 'digitalDocImageUrl'}
                  className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold px-4 py-2 rounded-lg transition"
                >
                  Generate Updated Digital Document from Form Data
                </button>
              </div>
            </div>

            <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-4">
              <h3 className="font-bold text-[#055D37] mb-3 flex items-center gap-2 text-sm">
                <Clock size={17} /> Portal Access Control (Expiry Date & Temporary Hold)
              </h3>
              <div className="grid md:grid-cols-3 gap-4 items-end">
                <Field label="Access Valid Until (Expiry Date)">
                  <input
                    type="date"
                    className="w-full border bg-white p-2 rounded"
                    value={form.accessExpiryDate}
                    onChange={(e) => setForm({ ...form, accessExpiryDate: e.target.value })}
                  />
                </Field>

                <div className="flex flex-wrap gap-1.5 pb-1">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, accessExpiryDate: addDaysToToday(30) })}
                    className="text-xs bg-white border border-gray-300 hover:border-[#055D37] px-2.5 py-1.5 rounded"
                  >
                    +1 Month
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, accessExpiryDate: addDaysToToday(180) })}
                    className="text-xs bg-white border border-gray-300 hover:border-[#055D37] px-2.5 py-1.5 rounded"
                  >
                    +6 Months
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, accessExpiryDate: addDaysToToday(365) })}
                    className="text-xs bg-white border border-gray-300 hover:border-[#055D37] px-2.5 py-1.5 rounded"
                  >
                    +1 Year
                  </button>
                  {form.accessExpiryDate && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, accessExpiryDate: '' })}
                      className="text-xs text-red-600 px-2 py-1.5 hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="pb-2">
                  <label className="inline-flex items-center gap-2 text-sm font-medium text-orange-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isOnHold}
                      onChange={(e) => setForm({ ...form, isOnHold: e.target.checked })}
                    />
                    Temporary Hold (Suspend Access)
                  </label>
                </div>
              </div>
            </div>

            <div>
              <h3 className="font-bold text-[#055D37] border-b pb-2 mb-4">2. Login & Personal Details</h3>

              {editingId && (
                <div className="mb-4 p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="font-bold text-amber-900 flex items-center gap-1.5">
                      <Key size={15} /> Current Login Info:
                    </span>
                    <span>
                      Username: <strong className="font-mono text-gray-900">{editingSavedCred?.username || '-'}</strong>
                    </span>
                    <span>
                      Saved Password:{' '}
                      <strong className="font-mono text-gray-900">
                        {editingSavedCred?.password ? editingSavedCred.password : 'Not cached on this device (set a new one below)'}
                      </strong>
                    </span>
                  </div>
                  {editingSavedCred?.password && (
                    <button
                      type="button"
                      onClick={() => copyCredentialText('edit-pass', editingSavedCred.password)}
                      className="bg-white border border-amber-300 text-amber-900 px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 hover:bg-amber-100"
                    >
                      {copiedCredKey === 'edit-pass' ? <Check size={13} /> : <Copy size={13} />}
                      {copiedCredKey === 'edit-pass' ? 'Copied' : 'Copy Password'}
                    </button>
                  )}
                </div>
              )}

              <div className="grid md:grid-cols-3 gap-4">
                <Field label={editingId ? 'Login Username' : 'Login Username *'}>
                  <input
                    required={!editingId}
                    autoComplete="off"
                    placeholder="e.g. emp101"
                    className="w-full border p-2 rounded"
                    value={form.username}
                    onChange={e => setForm({ ...form, username: e.target.value })}
                  />
                </Field>
                <Field label={editingId ? 'New Password (optional to reset)' : 'Login Password *'}>
                  <div className="relative">
                    <input
                      required={!editingId}
                      type={showEmpPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder={editingId ? 'Leave blank to keep current' : 'Password'}
                      className="w-full border p-2 pe-9 rounded"
                      value={form.password}
                      onChange={e => setForm({ ...form, password: e.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() => setShowEmpPassword(!showEmpPassword)}
                      className="absolute inset-y-0 end-2.5 flex items-center text-gray-500 hover:text-[#055D37]"
                    >
                      {showEmpPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </Field>
                <Field label="Full Name *">
                  <input required placeholder="e.g. SAJID MOLLA" className="w-full border p-2 rounded" value={form.fullName} onChange={e => setForm({...form, fullName: e.target.value})} />
                </Field>
                <Field label="Birth City">
                  <input placeholder="e.g. Dhaka" className="w-full border p-2 rounded" value={form.birthCity} onChange={e => setForm({...form, birthCity: e.target.value})} />
                </Field>
                <Field label="Birth Country/Region">
                  <input placeholder="e.g. Bangladesh" className="w-full border p-2 rounded" value={form.birthCountry} onChange={e => setForm({...form, birthCountry: e.target.value})} />
                </Field>
                <Field label="Date of Birth">
                  <input type="date" className="w-full border p-2 rounded" value={form.dateOfBirth} onChange={e => setForm({...form, dateOfBirth: e.target.value})} />
                </Field>
                <Field label="Marital Status">
                  <select className="w-full border p-2 rounded" value={form.maritalStatus} onChange={e => setForm({...form, maritalStatus: e.target.value})}>
                    <option value="SINGLE">SINGLE</option>
                    <option value="MARRIED">MARRIED</option>
                  </select>
                </Field>
                <Field label="No. of Sponsorship Transfers">
                  <input type="number" className="w-full border p-2 rounded" value={form.sponsorshipTransfers} onChange={e => setForm({...form, sponsorshipTransfers: e.target.value})} />
                </Field>
                <Field label="Religion">
                  <input placeholder="e.g. Islam" className="w-full border p-2 rounded" value={form.religion} onChange={e => setForm({...form, religion: e.target.value})} />
                </Field>
                <Field label="Blood Type">
                  <input placeholder="e.g. O+" className="w-full border p-2 rounded" value={form.bloodType} onChange={e => setForm({...form, bloodType: e.target.value})} />
                </Field>
                <Field label="Travel Status">
                  <select className="w-full border p-2 rounded" value={form.travelStatus} onChange={e => setForm({...form, travelStatus: e.target.value})}>
                    <option value="Inside">Inside (Inside Kingdom)</option>
                    <option value="Outside">Outside (Outside Kingdom)</option>
                  </select>
                </Field>
                <div className="flex items-center gap-6 pt-5">
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={form.workPermit} onChange={e => setForm({...form, workPermit: e.target.checked})} />
                    Work Permit
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={form.biometricsCollected} onChange={e => setForm({...form, biometricsCollected: e.target.checked})} />
                    Biometrics Collected
                  </label>
                </div>
              </div>
            </div>

            <div>
              <h3 className="font-bold text-[#055D37] border-b pb-2 mb-4">
                3. Resident ID Details <span className="text-xs font-normal text-gray-500">(ID Version will be auto-saved as 1)</span>
              </h3>
              <div className="grid md:grid-cols-3 gap-4">
                <Field label="Resident ID Number">
                  <input placeholder="e.g. 2631107279" className="w-full border p-2 rounded" value={form.residentIdNumber} onChange={e => setForm({...form, residentIdNumber: e.target.value})} />
                </Field>
                <Field label="Resident ID Issuing Date">
                  <input type="date" className="w-full border p-2 rounded" value={form.residentIdIssueDate} onChange={e => setForm({...form, residentIdIssueDate: e.target.value})} />
                </Field>
                <Field label="Resident ID Expiry Date">
                  <input type="date" className="w-full border p-2 rounded" value={form.residentIdExpiryDate} onChange={e => setForm({...form, residentIdExpiryDate: e.target.value})} />
                </Field>
              </div>
            </div>

            <div>
              <h3 className="font-bold text-[#055D37] border-b pb-2 mb-4">4. Passport Details</h3>
              <div className="grid md:grid-cols-3 gap-4">
                <Field label="Passport Number">
                  <input placeholder="e.g. A17566682" className="w-full border p-2 rounded" value={form.passportNumber} onChange={e => setForm({...form, passportNumber: e.target.value})} />
                </Field>
                <Field label="Passport Type">
                  <input placeholder="e.g. Normal" className="w-full border p-2 rounded" value={form.passportType} onChange={e => setForm({...form, passportType: e.target.value})} />
                </Field>
                <Field label="Passport Issuing Date">
                  <input type="date" className="w-full border p-2 rounded" value={form.passportIssueDate} onChange={e => setForm({...form, passportIssueDate: e.target.value})} />
                </Field>
                <Field label="Passport Expiry Date">
                  <input type="date" className="w-full border p-2 rounded" value={form.passportExpiryDate} onChange={e => setForm({...form, passportExpiryDate: e.target.value})} />
                </Field>
                <Field label="Issuing City">
                  <input placeholder="e.g. BANGLADESH" className="w-full border p-2 rounded" value={form.passportIssueCity} onChange={e => setForm({...form, passportIssueCity: e.target.value})} />
                </Field>
                <Field label="Passport Status">
                  <input placeholder="e.g. Active" className="w-full border p-2 rounded" value={form.passportStatus} onChange={e => setForm({...form, passportStatus: e.target.value})} />
                </Field>
                <Field label="Amount Deposit">
                  <input placeholder="e.g. SAR 0.00" className="w-full border p-2 rounded" value={form.passportDeposit} onChange={e => setForm({...form, passportDeposit: e.target.value})} />
                </Field>
              </div>
            </div>

            <div>
              <h3 className="font-bold text-[#055D37] border-b pb-2 mb-4">5. Sponsor, Health Insurance & Hajj Details</h3>
              <div className="grid md:grid-cols-3 gap-4">
                <Field label="Sponsor Name">
                  <input placeholder="Sponsor Name" className="w-full border p-2 rounded" value={form.sponsorName} onChange={e => setForm({...form, sponsorName: e.target.value})} />
                </Field>
                <Field label="Sponsor Code">
                  <input placeholder="Sponsor Code" className="w-full border p-2 rounded" value={form.sponsorCode} onChange={e => setForm({...form, sponsorCode: e.target.value})} />
                </Field>
                <Field label="Sponsor Phone">
                  <input placeholder="Contact Phone" className="w-full border p-2 rounded" value={form.sponsorPhone} onChange={e => setForm({...form, sponsorPhone: e.target.value})} />
                </Field>

                <Field label="Insurance Provider">
                  <input placeholder="Provider Name" className="w-full border p-2 rounded" value={form.insuranceProvider} onChange={e => setForm({...form, insuranceProvider: e.target.value})} />
                </Field>
                <Field label="Policy Number">
                  <input placeholder="Policy Number" className="w-full border p-2 rounded" value={form.policyNumber} onChange={e => setForm({...form, policyNumber: e.target.value})} />
                </Field>
                <Field label="Insurance Issuing Date">
                  <input type="date" className="w-full border p-2 rounded" value={form.insuranceIssueDate} onChange={e => setForm({...form, insuranceIssueDate: e.target.value})} />
                </Field>
                <Field label="Insurance Expiry Date">
                  <input type="date" className="w-full border p-2 rounded" value={form.insuranceExpiry} onChange={e => setForm({...form, insuranceExpiry: e.target.value})} />
                </Field>

                <Field label="Hajj Permit Status">
                  <input placeholder="e.g. Not Applied" className="w-full border p-2 rounded" value={form.hajjPermitStatus} onChange={e => setForm({...form, hajjPermitStatus: e.target.value})} />
                </Field>
                <Field label="Last Hajj Year">
                  <input type="number" placeholder="e.g. 2024" className="w-full border p-2 rounded" value={form.lastHajjYear} onChange={e => setForm({...form, lastHajjYear: e.target.value})} />
                </Field>
                <div className="flex items-center pt-5">
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={form.hajjEligible} onChange={e => setForm({...form, hajjEligible: e.target.checked})} />
                    Hajj Eligible
                  </label>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => { setShowForm(false); setEditingId(null); }}
                className="px-5 py-2 rounded-lg border text-gray-600 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!!uploadingField || scanning}
                className="bg-[#055D37] text-white px-6 py-2 rounded-lg font-semibold hover:bg-[#04492B]"
              >
                {editingId ? 'Update Employee' : 'Save Employee'}
              </button>
            </div>
          </form>
        )}

        {/* সার্চ, ফিল্টার ও সর্টিং বার */}
        <div className="bg-white p-4 rounded-xl shadow-sm mb-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="relative flex-1">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Name, Username, Resident ID, or Passport No..."
              className="w-full border border-gray-200 rounded-lg pl-10 pr-8 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#055D37]"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X size={16} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <div className="flex items-center gap-1.5 border border-gray-200 rounded-lg px-2.5 py-1.5 bg-gray-50">
              <Filter size={15} className="text-[#055D37]" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-transparent text-sm text-gray-700 focus:outline-none"
              >
                <option value="all">All Status</option>
                <option value="active">Active Only</option>
                <option value="expiring">Expiring Within 1 Month</option>
                <option value="hold">On Hold</option>
                <option value="expired">Expired</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 border border-gray-200 rounded-lg px-2.5 py-1.5 bg-gray-50">
              <ArrowUpDown size={15} className="text-[#055D37]" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-transparent text-sm text-gray-700 focus:outline-none"
              >
                <option value="newest">Sort: Newest First</option>
                <option value="name_asc">Name (A - Z)</option>
                <option value="name_desc">Name (Z - A)</option>
                <option value="expiry_asc">Expiry Date (Soonest)</option>
                <option value="resident_id">Resident ID</option>
              </select>
            </div>
          </div>
        </div>

        {/* এমপ্লয়ী লিস্ট টেবিল */}
        <div className="bg-white rounded-xl shadow overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-gray-50 border-b text-xs uppercase text-gray-600">
              <tr>
                <th className="p-4">Employee</th>
                <th className="p-4">Login Info (User / Pass)</th>
                <th className="p-4">Resident ID</th>
                <th className="p-4">Passport No</th>
                <th className="p-4">Access Until</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y text-sm">
              {filteredEmployees.map((emp) => {
                const status = getAccessStatus(emp);
                const cred = getEmployeeCredentials(emp);
                const isPassVisible = !!visiblePasswords[emp.employeeId];

                return (
                  <tr key={emp.employeeId} className="hover:bg-gray-50">
                    <td className="p-4">
                      <div className="flex items-center gap-3 font-medium">
                        <Avatar photoUrl={emp.photoUrl} size="w-9 h-9" />
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-gray-800">{emp.fullName}</span>

                            {status.code === 'expiring' && (
                              <span
                                title="Access expiring within 1 month"
                                className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 border border-amber-300 text-[11px] font-bold px-2 py-0.5 rounded-full animate-pulse"
                              >
                                <AlertTriangle size={12} className="text-amber-600" />
                                {status.label}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-gray-400">
                            {emp.sponsor?.sponsorName || 'No sponsor'}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="p-4 text-xs">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-gray-400">User:</span>
                          <span className="font-mono font-semibold text-gray-800">{cred.username}</span>
                          {cred.username !== '-' && (
                            <button
                              type="button"
                              onClick={() => copyCredentialText(`u-${emp.employeeId}`, cred.username)}
                              className="text-[#055D37] hover:bg-emerald-50 p-1 rounded"
                              title="Copy Username"
                            >
                              {copiedCredKey === `u-${emp.employeeId}` ? <Check size={13} /> : <Copy size={13} />}
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="text-gray-400">Pass:</span>
                          {cred.password ? (
                            <>
                              <span className="font-mono font-semibold text-gray-800">
                                {isPassVisible ? cred.password : '••••••••'}
                              </span>
                              <button
                                type="button"
                                onClick={() => togglePasswordVisibility(emp.employeeId)}
                                className="text-gray-500 hover:text-[#055D37] p-1 rounded"
                                title={isPassVisible ? 'Hide Password' : 'Show Password'}
                              >
                                {isPassVisible ? <EyeOff size={13} /> : <Eye size={13} />}
                              </button>
                              <button
                                type="button"
                                onClick={() => copyCredentialText(`p-${emp.employeeId}`, cred.password)}
                                className="text-[#055D37] hover:bg-emerald-50 p-1 rounded"
                                title="Copy Password"
                              >
                                {copiedCredKey === `p-${emp.employeeId}` ? <Check size={13} /> : <Copy size={13} />}
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startEdit(emp)}
                              className="text-amber-700 hover:underline font-medium"
                              title="Click to set/view password"
                            >
                              Set / Reset
                            </button>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="p-4 font-mono text-xs">{emp.residentIdNumber || '-'}</td>
                    <td className="p-4 font-mono text-xs">{emp.passportNumber || '-'}</td>
                    <td className="p-4 text-xs text-gray-600">
                      {emp.user?.accessExpiryDate ? formatDate(emp.user.accessExpiryDate) : 'Unlimited'}
                    </td>

                    <td className="p-4">
                      {status.code === 'hold' && (
                        <span className="bg-orange-100 text-orange-700 px-2.5 py-1 rounded-full text-xs font-semibold">
                          On Hold
                        </span>
                      )}
                      {status.code === 'expired' && (
                        <span className="bg-red-100 text-red-700 px-2.5 py-1 rounded-full text-xs font-semibold">
                          Expired
                        </span>
                      )}
                      {status.code === 'expiring' && (
                        <span className="bg-amber-100 text-amber-800 px-2.5 py-1 rounded-full text-xs font-semibold">
                          Expiring Soon
                        </span>
                      )}
                      {status.code === 'active' && (
                        <span className="bg-[#DDF0E6] text-[#055D37] px-2.5 py-1 rounded-full text-xs font-semibold">
                          Active
                        </span>
                      )}
                    </td>

                    <td className="p-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => handleToggleHold(emp)}
                        className={`p-1.5 rounded-lg transition ${
                          emp.user?.isOnHold
                            ? 'text-emerald-600 hover:bg-emerald-50'
                            : 'text-orange-600 hover:bg-orange-50'
                        }`}
                        title={emp.user?.isOnHold ? 'Release Hold (Activate)' : 'Put on Temporary Hold'}
                      >
                        {emp.user?.isOnHold ? <PlayCircle size={18} /> : <PauseCircle size={18} />}
                      </button>

                      <button
                        onClick={() => startEdit(emp)}
                        className="text-[#055D37] hover:bg-emerald-50 p-1.5 rounded-lg transition"
                        title="Edit"
                      >
                        <Edit size={18} />
                      </button>

                      <button
                        onClick={() => handleDelete(emp.employeeId)}
                        className="text-red-600 hover:bg-red-50 p-1.5 rounded-lg transition"
                        title="Delete"
                      >
                        <Trash2 size={18} />
                      </button>
                    </td>
                  </tr>
                );
              })}

              {filteredEmployees.length === 0 && (
                <tr>
                  <td colSpan="7" className="p-8 text-center text-gray-400">
                    No matching employees found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <label className="block text-xs font-semibold text-gray-600 mb-1">{label}</label>
      {children}
    </div>
  );
}

function ImageUploadBox({ label, imageUrl, uploading, onChange }) {
  const src = resolveImageUrl(imageUrl);
  return (
    <div className="border-2 border-dashed border-gray-300 rounded-xl p-3 text-center bg-gray-50">
      <div className="text-xs font-semibold text-gray-700 mb-2">{label}</div>
      {src ? (
        <img src={src} alt={label} className="w-full h-28 object-cover rounded-lg mb-2 border" />
      ) : (
        <div className="h-28 flex items-center justify-center text-gray-400 text-xs mb-2">
          No image selected
        </div>
      )}
      <label className="inline-flex items-center gap-1.5 bg-[#055D37] text-white text-xs px-3 py-1.5 rounded-lg cursor-pointer hover:bg-[#04492B]">
        <Upload size={14} />
        {uploading ? 'Uploading...' : 'Choose Picture'}
        <input type="file" accept="image/*" className="hidden" onChange={onChange} />
      </label>
    </div>
  );
}