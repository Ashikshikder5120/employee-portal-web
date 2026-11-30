import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import * as signalR from '@microsoft/signalr';
import api from './api';
import { scanDocumentImage, generateDigitalDocFile, extractPhotoFromDocument } from './documentUtils';
import {
  User, HeartPulse, Building2, ChevronDown, ChevronUp, ChevronRight,
  LogOut, Plus, Trash2, Edit, Users, Phone, Search, Settings, Bell,
  ArrowLeft, Copy, Check, Home, UserCheck, Briefcase, LayoutGrid,
  MessageSquare, FileText, CreditCard, BookOpen, X, Upload, ShieldCheck,
  Eye, EyeOff, PauseCircle, PlayCircle, AlertTriangle, Clock, Filter, ArrowUpDown, Key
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

  // লগইন সাবমিট হ্যান্ডলার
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
      className="min-h-screen flex flex-col font-sans text-gray-800 bg-[#F5F6F7]"
      style={{ paddingBottom: native ? 'max(env(safe-area-inset-bottom), 48px)' : undefined }}
    >
      {/* টপ ন্যাভবার */}
      <nav
        className="bg-white shadow-sm sticky top-0 z-50"
        style={{ paddingTop: native ? 'max(env(safe-area-inset-top), 32px)' : undefined }}
      >
        <div className="max-w-6xl mx-auto px-4 py-3 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <TopBrandLogos />
            <span className="font-bold text-xl text-[#006B43]">Employee Portal</span>
          </div>
        </div>
      </nav>

      {/* হিরো সেকশন ও লগইন কার্ড */}
      <section className="bg-gradient-to-br from-[#005535] via-[#006B43] to-[#004D30] text-white py-14 px-4 flex-1 flex items-center">
        <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-10 items-center w-full">
          <div>
            <span className="bg-white/15 text-emerald-50 text-xs px-3 py-1 rounded-full uppercase tracking-wider">
              Digital Employee Platform
            </span>
            <h1 className="text-3xl md:text-5xl font-bold mt-4 leading-tight">
              Access Your Digital Documents & Profile
            </h1>
            <p className="text-emerald-100 mt-4 text-sm md:text-base">
              View your Resident ID, Passport, Personal Details, Sponsor, and Health Insurance anytime.
            </p>
          </div>

          <div className="bg-white text-gray-800 rounded-2xl shadow-xl p-6 md:p-8 max-w-md w-full mx-auto">
            <h2 className="text-xl font-bold text-[#006B43] mb-1">Log in</h2>
            <p className="text-xs text-gray-500 mb-5">Enter your Username / ID & Password</p>

            {error && (
              <div className="bg-red-50 text-red-600 text-sm p-3 rounded-lg mb-4 border border-red-200">
                {error}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Username / ID</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. admin or emp101"
                  className="w-full border rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#006B43]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full border rounded-lg px-3 py-2.5 pe-10 focus:outline-none focus:ring-2 focus:ring-[#006B43]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 end-3 flex items-center text-gray-500 hover:text-[#006B43]"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#006B43] hover:bg-[#005535] text-white font-semibold py-2.5 rounded-lg transition"
              >
                {loading ? 'Logging in...' : 'Log In'}
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* ফুটার */}
      <footer className="bg-[#003D26] text-emerald-100 py-5 px-4">
        <div className="max-w-6xl mx-auto flex justify-between items-center text-xs">
          <span>© 2026 Digital Employee Portal</span>
          <span className="flex items-center gap-1"><Phone size={13} /> HR Support</span>
        </div>
      </footer>
    </div>
  );
}

/* ==================== ২. এমপ্লয়ী ড্যাশবোর্ড (Android Back Button + Safe Area + Live Sync) ==================== */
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

  // ব্যাকগ্রাউন্ডে প্রোফাইল ডাটা ফেচ করা (Hold বা Expired হলে অটো লগআউট হবে)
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
    <div className="min-h-screen bg-[#F5F6F8] flex flex-col md:flex-row font-sans select-none">
      {toastMessage && (
        <div
          className="fixed left-1/2 -translate-x-1/2 bg-[#006B43] text-white text-xs font-semibold px-4 py-2 rounded-full shadow-lg z-50"
          style={{ top: native ? 'max(env(safe-area-inset-top), 40px)' : '16px' }}
        >
          {toastMessage}
        </div>
      )}

      {/* -------- ডেক্সটপ সাইডবার -------- */}
      <aside className="hidden md:flex md:flex-col w-64 bg-white border-r border-gray-200 min-h-screen sticky top-0 h-screen shrink-0">
        <div className="p-5 border-b border-gray-100 flex items-center gap-3">
          <TopBrandLogos />
          <span className="font-bold text-[#006B43] text-lg">Portal</span>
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
                    ? 'bg-[#DDF0E6] text-[#006B43] font-semibold'
                    : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                <Icon size={19} />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="p-4 border-t border-gray-100">
          <button
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 bg-red-50 text-red-600 hover:bg-red-100 py-2.5 rounded-xl text-sm font-semibold transition"
          >
            <LogOut size={17} /> Logout
          </button>
        </div>
      </aside>

      {/* -------- মেইন কন্টেন্ট এরিয়া -------- */}
      <div className="flex-1 flex flex-col min-h-screen pb-32 md:pb-8">
        {screen === 'home' && (
          <>
            <header
              className="bg-white md:bg-[#F5F6F8] px-4 md:px-8 pt-4 pb-3 flex items-center justify-between sticky top-0 z-30 border-b md:border-b-0 border-gray-100"
              style={{ paddingTop: native ? 'max(env(safe-area-inset-top), 34px)' : undefined }}
            >
              <div className="md:hidden">
                <TopBrandLogos />
              </div>
              <h1 className="hidden md:block text-xl font-bold text-[#1C1E21]">Dashboard</h1>

              <div className="flex items-center gap-3 text-[#006B43]">
                <button
                  type="button"
                  onClick={() => navigateTo('personalDetails')}
                  className="p-2 rounded-full active:bg-emerald-50 touch-manipulation"
                  title="Search Details"
                >
                  <Search size={20} strokeWidth={2} />
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('profile')}
                  className="p-2 rounded-full active:bg-emerald-50 touch-manipulation"
                  title="Profile Settings"
                >
                  <Settings size={20} strokeWidth={2} />
                </button>
                <button
                  type="button"
                  onClick={() => fetchProfile(true)}
                  className="p-2 rounded-full active:bg-emerald-50 touch-manipulation"
                  title="Refresh Profile"
                >
                  <Bell size={20} strokeWidth={2} />
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  title="Logout"
                  className="text-red-600 md:hidden p-2 rounded-full active:bg-red-50 touch-manipulation"
                >
                  <LogOut size={20} />
                </button>
              </div>
            </header>

            <div className="w-full max-w-5xl mx-auto px-4 md:px-8 pt-4 grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 space-y-4">
                <div
                  onClick={() => navigateTo('profile')}
                  className="bg-white rounded-2xl p-4 shadow-[0_1px_4px_rgba(0,0,0,0.05)] flex items-center gap-4 cursor-pointer active:scale-[0.99] transition touch-manipulation"
                >
                  <Avatar photoUrl={profile?.photoUrl} size="w-14 h-16" />
                  <div className="flex-1">
                    <h2 className="font-bold text-[#1C1E21] text-[17px] tracking-wide leading-snug">
                      {empName}
                    </h2>
                    <p className="text-gray-500 text-sm mt-0.5">ID No.: {idNumber}</p>
                  </div>
                  <ChevronRight className="text-gray-400" size={20} />
                </div>

                <div className="bg-[#DDF0E6] rounded-2xl p-4 flex items-start gap-3">
                  <div className="bg-[#006B43] text-white p-2 rounded-lg shrink-0 mt-0.5">
                    <FileText size={18} />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold text-[#1C1E21] text-sm">Take a Quick Survey</h3>
                    <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                      Share your experience with Portal to help us improve.
                    </p>
                    <div className="text-right mt-2">
                      <button
                        type="button"
                        onClick={() => showToast('Thank you! Survey feature coming soon.')}
                        className="text-[#006B43] font-semibold text-xs hover:underline py-1 px-2"
                      >
                        Start Survey
                      </button>
                    </div>
                  </div>
                </div>

                <div className="pt-1">
                  <h3 className="font-bold text-[#1C1E21] text-base mb-3">Quick Access</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => navigateTo('passport')}
                      className="bg-white p-4 rounded-2xl shadow-[0_1px_4px_rgba(0,0,0,0.05)] flex items-center gap-3 text-left hover:border-[#006B43] border border-transparent transition touch-manipulation"
                    >
                      <BookOpen className="text-[#006B43]" size={22} />
                      <span className="text-sm font-medium text-gray-700">My Passport</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo('residentId')}
                      className="bg-white p-4 rounded-2xl shadow-[0_1px_4px_rgba(0,0,0,0.05)] flex items-center gap-3 text-left hover:border-[#006B43] border border-transparent transition touch-manipulation"
                    >
                      <CreditCard className="text-[#006B43]" size={22} />
                      <span className="text-sm font-medium text-gray-700">Resident ID</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <h3 className="font-bold text-[#1C1E21] text-base mb-3">My Digital Documents</h3>

                {docLoading ? (
                  <div className="bg-white rounded-2xl h-56 flex flex-col items-center justify-center shadow-sm">
                    <AbsherBarcodeLogo large />
                    <span className="text-xs text-gray-500 mt-3">Loading...</span>
                  </div>
                ) : profile?.digitalDocImageUrl ? (
                  <div
                    onClick={() => openFullScreenImage(resolveImageUrl(profile.digitalDocImageUrl))}
                    className="rounded-2xl overflow-hidden shadow-md border border-gray-200 bg-white cursor-pointer active:scale-[0.98] transition"
                  >
                    <img
                      src={resolveImageUrl(profile.digitalDocImageUrl)}
                      alt="Digital Document"
                      className="w-full h-56 md:h-64 object-cover"
                    />
                  </div>
                ) : (
                  <div className="bg-white rounded-2xl p-10 text-center text-gray-400 text-sm border border-dashed">
                    No Digital Document image uploaded.
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => showToast('HR Support Chat: Contact your administrator.')}
              style={{ bottom: native ? 'calc(max(env(safe-area-inset-bottom), 50px) + 72px)' : undefined }}
              className="fixed bottom-20 right-4 md:bottom-6 md:right-6 w-12 h-12 bg-[#006B43] text-white rounded-full shadow-lg flex items-center justify-center hover:bg-[#005535] z-30 touch-manipulation"
            >
              <MessageSquare size={22} />
            </button>
          </>
        )}

        {screen === 'profile' && (
          <>
            <SubHeader title="My Profile" onBack={() => goBack('home')} />
            <div className="w-full max-w-4xl mx-auto p-4 md:p-8 grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-5">
                <div className="bg-white rounded-2xl p-6 shadow-[0_1px_4px_rgba(0,0,0,0.05)] text-center mt-8 md:mt-0 relative">
                  <div className="-mt-14 md:mt-0 mb-3 flex justify-center">
                    <Avatar photoUrl={profile?.photoUrl} size="w-20 h-24 shadow-md border-2 border-white" />
                  </div>
                  <h2 className="font-bold text-[#1C1E21] text-lg tracking-wide">{empName}</h2>
                  <div className="flex items-center justify-center gap-1.5 text-sm text-gray-500 mt-1">
                    <span>ID No. {idNumber}</span>
                    {idNumber !== '-' && (
                      <button type="button" onClick={() => copyToClipboard(idNumber)} className="text-[#006B43] p-1">
                        {copiedText === idNumber ? <Check size={15} /> : <Copy size={15} />}
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('personalDetails')}
                    className="mt-4 text-[#006B43] font-semibold text-sm inline-flex items-center gap-1 hover:underline py-1.5 px-3 rounded-lg active:bg-emerald-50 touch-manipulation"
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
                    className="bg-white rounded-2xl p-5 shadow-[0_1px_4px_rgba(0,0,0,0.05)] text-left space-y-4 active:scale-[0.98] transition touch-manipulation"
                  >
                    <BookOpen className="text-[#006B43]" size={26} strokeWidth={1.7} />
                    <div className="font-medium text-gray-800 text-sm">My Passport</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateTo('residentId')}
                    className="bg-white rounded-2xl p-5 shadow-[0_1px_4px_rgba(0,0,0,0.05)] text-left space-y-4 active:scale-[0.98] transition touch-manipulation"
                  >
                    <CreditCard className="text-[#006B43]" size={26} strokeWidth={1.7} />
                    <div className="font-medium text-gray-800 text-sm">My Resident ID</div>
                  </button>
                </div>

                <div className="bg-white rounded-2xl shadow-[0_1px_4px_rgba(0,0,0,0.05)] divide-y divide-gray-100">
                  <button
                    type="button"
                    onClick={() => showToast('No active Visa records found.')}
                    className="w-full p-4 flex items-center justify-between text-gray-700 active:bg-gray-50 touch-manipulation"
                  >
                    <div className="flex items-center gap-3.5">
                      <FileText className="text-[#006B43]" size={22} strokeWidth={1.7} />
                      <span className="text-sm font-medium">My Visa</span>
                    </div>
                    <ChevronRight className="text-gray-400" size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => showToast('No Driving License records found.')}
                    className="w-full p-4 flex items-center justify-between text-gray-700 active:bg-gray-50 touch-manipulation"
                  >
                    <div className="flex items-center gap-3.5">
                      <CreditCard className="text-[#006B43]" size={22} strokeWidth={1.7} />
                      <span className="text-sm font-medium">My Driving License</span>
                    </div>
                    <ChevronRight className="text-gray-400" size={18} />
                  </button>
                </div>

                <div className="bg-gradient-to-r from-[#005938] via-[#0B734B] to-[#3B9E75] rounded-2xl p-5 text-white flex justify-end items-center shadow-sm">
                  <span className="bg-white/25 backdrop-blur-xs px-4 py-1.5 rounded-full text-xs font-semibold">
                    {profile?.travelStatus === 'Outside' ? 'Outside Kingdom' : 'Inside Kingdom'}
                  </span>
                </div>
              </div>
            </div>
          </>
        )}

        {screen === 'passport' && (
          <>
            <SubHeader title="My Passport" onBack={() => goBack('profile')} />
            <div className="w-full max-w-3xl mx-auto p-4 md:p-8 space-y-4">
              <div className="bg-white rounded-2xl p-4 shadow-[0_1px_4px_rgba(0,0,0,0.05)]">
                <div className="text-xs text-gray-500">Amount deposit</div>
                <div className="font-semibold text-gray-800 mt-1 text-sm">
                  {profile?.passportDeposit || 'SAR 0.00'}
                </div>
              </div>

              <div className="bg-white rounded-2xl p-5 shadow-[0_1px_4px_rgba(0,0,0,0.05)] space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-gray-100">
                  <BookOpen className="text-[#006B43]" size={24} strokeWidth={1.7} />
                  <h3 className="font-bold text-gray-800 text-base">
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
                  <div className="pt-3 border-t border-gray-100">
                    <div className="text-xs font-semibold text-gray-700 mb-2">Passport Image</div>
                    <img
                      src={resolveImageUrl(profile.passportImageUrl)}
                      alt="Passport"
                      onClick={() => openFullScreenImage(resolveImageUrl(profile.passportImageUrl))}
                      className="w-full max-w-md h-48 object-cover rounded-xl border cursor-pointer"
                    />
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {screen === 'residentId' && (
          <>
            <SubHeader title="My Resident ID" onBack={() => goBack('profile')} />
            <div className="w-full max-w-3xl mx-auto p-4 md:p-8">
              <div className="bg-white rounded-2xl p-5 shadow-[0_1px_4px_rgba(0,0,0,0.05)] space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-gray-100">
                  <CreditCard className="text-[#006B43]" size={24} strokeWidth={1.7} />
                  <h3 className="font-bold text-gray-800 text-base">My Resident ID</h3>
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

        {screen === 'personalDetails' && (
          <PersonalDetailsScreen profile={profile} onBack={() => goBack('profile')} />
        )}
      </div>

      {/* মোবাইল বটম ন্যাভিগেশন */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 px-2 pt-2 flex justify-around items-center z-40 shadow-[0_-2px_10px_rgba(0,0,0,0.05)]"
        style={{ paddingBottom: native ? 'max(env(safe-area-inset-bottom), 50px)' : '8px' }}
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
              className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl active:bg-emerald-50 touch-manipulation ${
                active ? 'text-[#006B43]' : 'text-gray-500'
              }`}
            >
              <Icon size={21} strokeWidth={active ? 2.4 : 1.8} />
              <span className="text-[11px] font-medium">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* ফুল-স্ক্রিন ইমেজ ভিউয়ার */}
      {fullScreenImage && (
        <div
          className="fixed inset-0 bg-[#121212]/95 z-50 flex items-center justify-center p-4"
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

/* ==================== হেল্পার কম্পোনেন্টসমূহ ==================== */
function TopBrandLogos() {
  return (
    <div className="flex items-center gap-2.5">
      <AbsherBarcodeLogo />
      <div className="w-8 h-8 rounded-full border-2 border-[#006B43] flex items-center justify-center text-[#006B43] bg-[#E8F5EE]">
        <ShieldCheck size={18} strokeWidth={2.2} />
      </div>
    </div>
  );
}

function AbsherBarcodeLogo({ large = false }) {
  const h = large ? 'h-11' : 'h-7';
  return (
    <div className={`flex items-end gap-[2.5px] ${h}`}>
      <div className="w-[3px] h-full bg-[#006B43] rounded-full" />
      <div className="w-[3px] h-4/5 bg-[#006B43] rounded-full" />
      <div className="w-[3px] h-full bg-[#006B43] rounded-full" />
      <div className="w-[3px] h-3/5 bg-[#006B43] rounded-full" />
      <div className="w-[3px] h-full bg-[#006B43] rounded-full" />
      <div className="w-[3px] h-4/5 bg-[#006B43] rounded-full" />
      <div className="w-[3px] h-full bg-[#006B43] rounded-full" />
    </div>
  );
}

function Avatar({ photoUrl, size = 'w-12 h-12' }) {
  const src = resolveImageUrl(photoUrl);
  return src ? (
    <img src={src} alt="User" className={`${size} rounded-lg object-cover border border-gray-200`} />
  ) : (
    <div className={`${size} rounded-lg bg-[#E6F2ED] text-[#006B43] flex items-center justify-center`}>
      <User size={26} />
    </div>
  );
}

function SubHeader({ title, onBack }) {
  const native = isNativeApp();
  return (
    <header
      className="bg-white md:bg-[#F5F6F8] px-4 py-3 flex items-center gap-2 sticky top-0 z-30 shadow-[0_1px_3px_rgba(0,0,0,0.04)]"
      style={{ paddingTop: native ? 'max(env(safe-area-inset-top), 34px)' : undefined }}
    >
      <button
        type="button"
        onClick={onBack}
        aria-label="Go Back"
        className="text-[#006B43] p-2.5 -ml-2 rounded-full hover:bg-emerald-50 active:bg-emerald-100 transition touch-manipulation flex items-center justify-center"
      >
        <ArrowLeft size={24} strokeWidth={2.3} />
      </button>
      <h1 className="font-semibold text-gray-800 text-[18px]">{title}</h1>
    </header>
  );
}

function DetailItem({ label, value, copyable, copied, onCopy }) {
  return (
    <div className="flex justify-between items-center">
      <div>
        <div className="text-xs font-semibold text-gray-700">{label}</div>
        <div className="text-sm text-gray-500 mt-0.5">{value}</div>
      </div>
      {copyable && (
        <button type="button" onClick={onCopy} className="text-[#006B43] p-2 hover:bg-emerald-50 rounded-lg touch-manipulation">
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
          icon={<User className="text-[#006B43]" size={20} />}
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
          icon={<HeartPulse className="text-[#006B43]" size={20} />}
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
          icon={<Building2 className="text-[#006B43]" size={20} />}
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
    <div className="bg-white rounded-2xl shadow-[0_1px_4px_rgba(0,0,0,0.05)] overflow-hidden">
      <button type="button" onClick={onToggle} className="w-full px-4 py-4 flex items-center justify-between text-left touch-manipulation">
        <div className="flex items-center gap-3">
          {icon}
          <span className="font-semibold text-gray-800 text-sm">{title}</span>
        </div>
        {isOpen ? <ChevronUp className="text-gray-400" size={18} /> : <ChevronDown className="text-gray-400" size={18} />}
      </button>
      {isOpen && <div className="px-5 pb-5 pt-2 border-t border-gray-100 space-y-3">{children}</div>}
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

  // ইউজারনেম ও পাসওয়ার্ড দেখানোর ও কপি করার স্টেট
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

    // নতুন তৈরি হওয়া ইউজারের username দিয়ে সংরক্ষিত পাসওয়ার্ডকে employeeId-এর সাথে লিংক করা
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

  // ফোনের ব্যাক বাটন চাপলে অ্যাডমিন ফর্ম খোলা থাকলে সেটি বন্ধ হবে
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

  // নির্দিষ্ট এমপ্লয়ীর ইউজারনেম ও পাসওয়ার্ড বের করার হেল্পার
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
      const msg = typeof data === 'string'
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
      className="min-h-screen bg-[#F5F6F7] pb-24"
      style={{ paddingBottom: native ? 'max(env(safe-area-inset-bottom), 64px)' : undefined }}
    >
      {/* অ্যাডমিন ন্যাভবার */}
      <nav
        className="bg-[#006B43] text-white px-6 py-4 flex justify-between items-center shadow sticky top-0 z-30"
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
            className="bg-[#006B43] hover:bg-[#005535] text-white px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-medium"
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
              statusFilter === 'active' ? 'bg-[#006B43] text-white border-[#006B43]' : 'bg-white text-[#006B43] border-emerald-200 hover:border-[#006B43]'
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
              <h3 className="font-bold text-[#006B43] border-b pb-2 mb-4">1. Pictures Upload (Employee, Digital Doc, Passport)</h3>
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
                <div className="mt-3 text-xs font-semibold text-[#006B43] bg-[#DDF0E6] px-4 py-2 rounded-lg">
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
              <h3 className="font-bold text-[#006B43] mb-3 flex items-center gap-2 text-sm">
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
                    className="text-xs bg-white border border-gray-300 hover:border-[#006B43] px-2.5 py-1.5 rounded"
                  >
                    +1 Month
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, accessExpiryDate: addDaysToToday(180) })}
                    className="text-xs bg-white border border-gray-300 hover:border-[#006B43] px-2.5 py-1.5 rounded"
                  >
                    +6 Months
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, accessExpiryDate: addDaysToToday(365) })}
                    className="text-xs bg-white border border-gray-300 hover:border-[#006B43] px-2.5 py-1.5 rounded"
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
              <h3 className="font-bold text-[#006B43] border-b pb-2 mb-4">2. Login & Personal Details</h3>

              {/* এডিট মোডে বর্তমান সংরক্ষিত ইউজারনেম ও পাসওয়ার্ড বক্স */}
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
                      className="absolute inset-y-0 end-2.5 flex items-center text-gray-500 hover:text-[#006B43]"
                    >
                      {showEmpPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </Field>
                <Field label="Full Name *">
                  <input required placeholder="e.g. NAIM FAKIR" className="w-full border p-2 rounded" value={form.fullName} onChange={e => setForm({...form, fullName: e.target.value})} />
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
              <h3 className="font-bold text-[#006B43] border-b pb-2 mb-4">
                3. Resident ID Details <span className="text-xs font-normal text-gray-500">(ID Version will be auto-saved as 1)</span>
              </h3>
              <div className="grid md:grid-cols-3 gap-4">
                <Field label="Resident ID Number">
                  <input placeholder="e.g. 2614964688" className="w-full border p-2 rounded" value={form.residentIdNumber} onChange={e => setForm({...form, residentIdNumber: e.target.value})} />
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
              <h3 className="font-bold text-[#006B43] border-b pb-2 mb-4">4. Passport Details</h3>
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
              <h3 className="font-bold text-[#006B43] border-b pb-2 mb-4">5. Sponsor, Health Insurance & Hajj Details</h3>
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
                className="bg-[#006B43] text-white px-6 py-2 rounded-lg font-semibold hover:bg-[#005535]"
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
              className="w-full border border-gray-200 rounded-lg pl-10 pr-8 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#006B43]"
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
              <Filter size={15} className="text-[#006B43]" />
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
              <ArrowUpDown size={15} className="text-[#006B43]" />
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

                    {/* ইউজারনেম ও পাসওয়ার্ড দেখার ও কপি করার কলাম */}
                    <td className="p-4 text-xs">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-gray-400">User:</span>
                          <span className="font-mono font-semibold text-gray-800">{cred.username}</span>
                          {cred.username !== '-' && (
                            <button
                              type="button"
                              onClick={() => copyCredentialText(`u-${emp.employeeId}`, cred.username)}
                              className="text-[#006B43] hover:bg-emerald-50 p-1 rounded"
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
                                className="text-gray-500 hover:text-[#006B43] p-1 rounded"
                                title={isPassVisible ? 'Hide Password' : 'Show Password'}
                              >
                                {isPassVisible ? <EyeOff size={13} /> : <Eye size={13} />}
                              </button>
                              <button
                                type="button"
                                onClick={() => copyCredentialText(`p-${emp.employeeId}`, cred.password)}
                                className="text-[#006B43] hover:bg-emerald-50 p-1 rounded"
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
                        <span className="bg-[#DDF0E6] text-[#006B43] px-2.5 py-1 rounded-full text-xs font-semibold">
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
                        className="text-[#006B43] hover:bg-emerald-50 p-1.5 rounded-lg transition"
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
      <label className="inline-flex items-center gap-1.5 bg-[#006B43] text-white text-xs px-3 py-1.5 rounded-lg cursor-pointer hover:bg-[#005535]">
        <Upload size={14} />
        {uploading ? 'Uploading...' : 'Choose Picture'}
        <input type="file" accept="image/*" className="hidden" onChange={onChange} />
      </label>
    </div>
  );
}