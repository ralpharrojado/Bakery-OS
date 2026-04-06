/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  onAuthStateChanged, 
  signOut, 
  signInAnonymously,
  User as FirebaseUser 
} from 'firebase/auth';
import { 
  collection, 
  doc, 
  getDoc, 
  setDoc, 
  onSnapshot, 
  query, 
  orderBy, 
  addDoc, 
  serverTimestamp, 
  increment, 
  updateDoc,
  Timestamp,
  writeBatch
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { 
  LayoutDashboard, 
  ShoppingBag, 
  Truck, 
  Trash2, 
  Plus, 
  Search,
  Edit2,
  LogOut, 
  ChevronRight, 
  Package, 
  PieChart as LucidePieChart, 
  History,
  User,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  X,
  BarChart3,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Calendar,
  Download
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, startOfDay, startOfWeek, startOfMonth, subDays, isAfter, isSameDay } from 'date-fns';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  BarChart, 
  Bar, 
  PieChart, 
  Pie, 
  Cell, 
  Legend 
} from 'recharts';

// --- Types ---

type Role = 'admin' | 'cashier';

interface UserProfile {
  uid: string;
  email: string;
  role: Role;
}

const CATEGORIES = ['Breads', 'Cakes', 'Pastries', 'Pies', 'Others'];

interface InventoryItem {
  id: string;
  name: string;
  category: string;
  unitType: 'Piece' | 'Layers' | 'Plates';
  unitsPerBulk: number; // e.g., 8 slices per plate, 1 piece per piece
  totalStock: number; // total sellable units (e.g. total slices)
  pricePerUnit: number; // price per slice or per piece
  sellUnitName: string;
  lastRestocked?: Timestamp;
}

interface TransactionItem {
  itemId: string;
  itemName: string;
  quantity: number;
  price: number;
  unitName: string;
  isBulk?: boolean; // true if sold as whole/bulk
  totalBaseUnits: number; // total units (e.g. total slices)
}

interface Transaction {
  id: string;
  type: 'sale' | 'delivery' | 'spoilage';
  items: TransactionItem[];
  totalAmount: number;
  timestamp: Timestamp;
  userId: string;
  reason?: string;
}

interface Expense {
  id: string;
  amount: number;
  reason: string;
  type: 'Personal' | 'Business';
  timestamp: Timestamp;
  userId: string;
}

// --- Utils ---

function getSellUnitName(unitType: 'Piece' | 'Layers' | 'Plates') {
  switch (unitType) {
    case 'Plates': return 'Slice';
    case 'Layers': return 'Serving';
    case 'Piece': return 'Piece';
    default: return 'Unit';
  }
}

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Components ---

const Button = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'ghost' }>(
  ({ className, variant = 'primary', ...props }, ref) => {
    const variants = {
      primary: 'bg-orange-600 text-white hover:bg-orange-700 shadow-sm',
      secondary: 'bg-white text-gray-900 border border-gray-200 hover:bg-gray-50 shadow-sm',
      danger: 'bg-red-600 text-white hover:bg-red-700 shadow-sm',
      ghost: 'bg-transparent text-gray-600 hover:bg-gray-100',
    };
    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-orange-500 focus:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none',
          variants[variant],
          className
        )}
        {...props}
      />
    );
  }
);

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'flex h-10 w-full rounded-md border border-gray-200 bg-white px-3 py-2 text-sm ring-offset-white file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-gray-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    />
  )
);

const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className }) => (
  <div className={cn('bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden', className)}>
    {children}
  </div>
);

// --- Error Boundary ---

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean; error: any }> {
  state = { hasError: false, error: null };

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error("Uncaught error:", error, errorInfo);
  }

  render() {
    const { hasError, error } = this.state;
    if (hasError) {
      let errorMessage = error?.message || String(error);
      let firestoreError: any = null;
      
      try {
        firestoreError = JSON.parse(errorMessage);
      } catch (e) {
        // Not a JSON error
      }

      return (
        <div className="min-h-screen bg-red-50 flex items-center justify-center p-4">
          <Card className="max-w-2xl w-full p-8 space-y-6">
            <div className="flex items-center gap-4 text-red-600">
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
                <AlertCircle size={24} />
              </div>
              <h2 className="text-2xl font-bold">Application Error</h2>
            </div>
            
            <p className="text-gray-600">
              An unexpected error occurred. This might be due to missing permissions or a network issue.
            </p>

            {firestoreError ? (
              <div className="space-y-4">
                <div className="p-4 bg-red-50 border border-red-100 rounded-lg">
                  <p className="text-sm font-bold text-red-700 mb-1">Firestore Error</p>
                  <p className="text-xs text-red-600 font-mono">{firestoreError.error}</p>
                </div>
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div className="p-3 bg-gray-50 rounded-lg">
                    <p className="font-bold text-gray-500 uppercase mb-1">Operation</p>
                    <p className="font-mono">{firestoreError.operationType}</p>
                  </div>
                  <div className="p-3 bg-gray-50 rounded-lg">
                    <p className="font-bold text-gray-500 uppercase mb-1">Path</p>
                    <p className="font-mono">{firestoreError.path}</p>
                  </div>
                </div>
                <div className="p-3 bg-gray-50 rounded-lg">
                  <p className="font-bold text-gray-500 uppercase mb-1 text-xs">Auth Context</p>
                  <p className="text-[10px] font-mono text-gray-400">UID: {firestoreError.authInfo.userId || 'Not Logged In'}</p>
                  <p className="text-[10px] font-mono text-gray-400">Email: {firestoreError.authInfo.email || 'N/A'}</p>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-gray-50 rounded-lg overflow-auto max-h-40">
                <code className="text-xs text-red-600">{errorMessage}</code>
              </div>
            )}

            <div className="flex gap-3">
              <Button onClick={() => window.location.reload()} className="flex-1">
                Refresh Page
              </Button>
              <Button variant="secondary" onClick={() => (this as any).setState({ hasError: false, error: null })} className="flex-1">
                Try Again
              </Button>
            </div>
          </Card>
        </div>
      );
    }

    return (this as any).props.children;
  }
}

// --- Firestore Error Handling ---

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// --- Main App ---

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}

function MainApp() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'inventory' | 'pos' | 'history' | 'delivery' | 'spoilage' | 'expenses' | null>(null);

  useEffect(() => {
    if (profile && !activeTab) {
      setActiveTab(profile.role === 'admin' ? 'dashboard' : 'pos');
    }
  }, [profile, activeTab]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loginCode, setLoginCode] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const ADMIN_CODE = '00135782589';
  const CASHIER_CODE = '0023478192';

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          const profileDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
          if (profileDoc.exists()) {
            setProfile(profileDoc.data() as UserProfile);
          } else {
            // This should only happen if they logged in but profile wasn't created
            setProfile(null);
          }
        } catch (err) {
          console.error('Error fetching profile:', err);
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!profile) return;

    const qInventory = query(collection(db, 'inventory'), orderBy('name'));
    const unsubInventory = onSnapshot(qInventory, (snapshot) => {
      setInventory(snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          name: data.name,
          category: data.category || 'Others',
          unitType: data.unitType ?? 'unit',
          unitsPerBulk: data.unitsPerBulk ?? data.slicesPerUnit ?? 1,
          totalStock: data.totalStock ?? data.totalSlices ?? 0,
          pricePerUnit: data.pricePerUnit ?? data.pricePerSlice ?? 0,
          sellUnitName: data.sellUnitName ?? 'Slice',
          lastRestocked: data.lastRestocked
        } as InventoryItem;
      }));
    }, (err) => {
      handleFirestoreError(err, OperationType.LIST, 'inventory');
    });

    const qTransactions = query(collection(db, 'transactions'), orderBy('timestamp', 'desc'));
    const unsubTransactions = onSnapshot(qTransactions, (snapshot) => {
      setTransactions(snapshot.docs.map(doc => {
        const data = doc.data();
        return {
          ...data,
          id: doc.id,
          totalAmount: data.totalAmount ?? 0,
          items: (data.items || []).map((item: any) => ({
            ...item,
            quantity: item.quantity ?? item.quantitySlices ?? 0,
            unitName: item.unitName ?? 'Slice'
          }))
        } as Transaction;
      }));
    }, (err) => {
      handleFirestoreError(err, OperationType.LIST, 'transactions');
    });

    const qExpenses = query(collection(db, 'expenses'), orderBy('timestamp', 'desc'));
    const unsubExpenses = onSnapshot(qExpenses, (snapshot) => {
      setExpenses(snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      } as Expense)));
    }, (err) => {
      handleFirestoreError(err, OperationType.LIST, 'expenses');
    });

    return () => {
      unsubInventory();
      unsubTransactions();
      unsubExpenses();
    };
  }, [profile]);

  useEffect(() => {
    if (profile?.role === 'admin' && activeTab === 'inventory') {
      setActiveTab('dashboard');
    }
  }, [profile]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoggingIn(true);

    try {
      let role: Role | null = null;
      if (loginCode === ADMIN_CODE) {
        role = 'admin';
      } else if (loginCode === CASHIER_CODE) {
        role = 'cashier';
      }

      if (!role) {
        setError('Invalid login code. Please try again.');
        setIsLoggingIn(false);
        return;
      }

      const userCredential = await signInAnonymously(auth);
      const firebaseUser = userCredential.user;

      const newProfile: UserProfile = {
        uid: firebaseUser.uid,
        email: role === 'admin' ? 'admin@bakery.os' : 'cashier@bakery.os',
        role: role,
      };

      await setDoc(doc(db, 'users', firebaseUser.uid), newProfile);
      setProfile(newProfile);
      setUser(firebaseUser);
    } catch (err: any) {
      if (err.code === 'auth/admin-restricted-operation') {
        setError('Anonymous Authentication is disabled. Please enable it in the Firebase Console (Authentication > Sign-in method > Anonymous).');
      } else {
        setError('Login failed. Please check your connection.');
      }
      console.error(err);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = () => {
    signOut(auth);
    setLoginCode('');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-orange-50 flex items-center justify-center">
        <motion.div 
          animate={{ scale: [1, 1.1, 1] }}
          transition={{ repeat: Infinity, duration: 1.5 }}
          className="text-orange-600 font-bold text-2xl"
        >
          Bakery OS...
        </motion.div>
      </div>
    );
  }

  if (!user || !profile) {
    return (
      <div className="min-h-screen bg-orange-50 flex items-center justify-center p-4">
        <Card className="max-w-md w-full p-8 space-y-6">
          <div className="text-center space-y-6">
            <div className="w-20 h-20 bg-orange-100 rounded-full flex items-center justify-center mx-auto text-orange-600">
              <Package size={40} />
            </div>
            <div className="space-y-2">
              <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Bakery OS</h1>
              <p className="text-gray-500">Inventory & Sales Management System</p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-bold text-gray-700 uppercase tracking-wider">
                Access Code
              </label>
              <Input 
                type="password"
                placeholder="Enter your login code"
                value={loginCode}
                onChange={(e) => setLoginCode(e.target.value)}
                className="py-6 text-center text-xl tracking-[0.5em] font-mono"
                required
              />
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 text-red-600 text-sm font-medium flex items-center gap-2">
                <AlertCircle size={16} />
                {error}
              </div>
            )}

            <Button 
              type="submit" 
              className="w-full py-6 text-lg"
              disabled={isLoggingIn}
            >
              {isLoggingIn ? 'Verifying...' : 'Login'}
            </Button>
          </form>

          <div className="pt-4 border-t border-gray-100 text-center space-y-2">
            <p className="text-xs text-gray-400">
              Please enter your assigned numeric access code to continue.
            </p>
            <div className="flex justify-center gap-4 text-[10px] text-gray-300 font-mono">
              <span>Admin: {ADMIN_CODE}</span>
              <span>Cashier: {CASHIER_CODE}</span>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-gray-200 flex flex-col hidden md:flex">
        <div className="p-6 border-b border-gray-100">
          <div className="flex items-center gap-2 text-orange-600 font-bold text-xl">
            <Package size={24} />
            <span>Bakery OS</span>
          </div>
        </div>
        
        <nav className="flex-1 p-4 space-y-2">
          {profile.role === 'admin' && (
            <>
              <SidebarItem 
                icon={<LayoutDashboard size={20} />} 
                label="Dashboard" 
                active={activeTab === 'dashboard'} 
                onClick={() => setActiveTab('dashboard')} 
              />
              <SidebarItem 
                icon={<Package size={20} />} 
                label="Inventory" 
                active={activeTab === 'inventory'} 
                onClick={() => setActiveTab('inventory')} 
              />
            </>
          )}
          <SidebarItem 
            icon={<ShoppingBag size={20} />} 
            label="Cashier (POS)" 
            active={activeTab === 'pos'} 
            onClick={() => setActiveTab('pos')} 
          />
          {profile.role === 'admin' && (
            <>
              <SidebarItem 
                icon={<Truck size={20} />} 
                label="Log Delivery" 
                active={activeTab === 'delivery'} 
                onClick={() => setActiveTab('delivery')} 
              />
              <SidebarItem 
                icon={<Trash2 size={20} />} 
                label="Log Spoilage" 
                active={activeTab === 'spoilage'} 
                onClick={() => setActiveTab('spoilage')} 
              />
              <SidebarItem 
                icon={<History size={20} />} 
                label="History" 
                active={activeTab === 'history'} 
                onClick={() => setActiveTab('history')} 
              />
              <SidebarItem 
                icon={<DollarSign size={20} />} 
                label="Expenses" 
                active={activeTab === 'expenses'} 
                onClick={() => setActiveTab('expenses')} 
              />
            </>
          )}
        </nav>

        <div className="p-4 border-t border-gray-100">
          <div className="flex items-center gap-3 p-2 rounded-lg bg-gray-50 mb-4">
            <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center text-orange-600">
              <User size={20} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">
                {profile.role === 'admin' ? 'Administrator' : 'Cashier'}
              </p>
              <p className="text-xs text-gray-500 capitalize">{profile.role}</p>
            </div>
          </div>
          <Button variant="ghost" onClick={handleLogout} className="w-full justify-start gap-2">
            <LogOut size={18} />
            Logout
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden">
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-8">
          <h2 className="text-xl font-semibold text-gray-900 capitalize">{activeTab?.replace('-', ' ')}</h2>
          <div className="flex items-center gap-4">
            {profile.role === 'admin' && (
              <div className="flex items-center gap-1 text-xs font-medium text-green-600 bg-green-50 px-2 py-1 rounded-full">
                <ShieldCheck size={14} />
                Admin Access
              </div>
            )}
            <div className="text-sm text-gray-500">
              {format(new Date(), 'EEEE, MMMM do')}
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-8">
          <AnimatePresence mode="wait">
            {activeTab === 'dashboard' && profile.role === 'admin' && (
              <AdminDashboard key="dashboard" transactions={transactions} inventory={inventory} expenses={expenses} />
            )}
            {activeTab === 'inventory' && (
              <InventoryView key="inventory" inventory={inventory} role={profile.role} />
            )}
            {activeTab === 'pos' && (
              <POSView inventory={inventory} userId={profile.uid} />
            )}
            {activeTab === 'delivery' && profile.role === 'admin' && (
              <DeliveryView inventory={inventory} userId={profile.uid} />
            )}
            {activeTab === 'spoilage' && profile.role === 'admin' && (
              <SpoilageView inventory={inventory} userId={profile.uid} />
            )}
            {activeTab === 'history' && (
              <HistoryView transactions={transactions} expenses={expenses} />
            )}
            {activeTab === 'expenses' && profile.role === 'admin' && (
              <ExpensesView expenses={expenses} userId={profile.uid} role={profile.role} />
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}

function SidebarItem({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all font-medium",
        active 
          ? "bg-orange-600 text-white shadow-lg shadow-orange-200" 
          : "text-gray-500 hover:bg-orange-50 hover:text-orange-600"
      )}
    >
      {icon}
      <span>{label}</span>
      {active && <motion.div layoutId="activeTab" className="ml-auto"><ChevronRight size={16} /></motion.div>}
    </button>
  );
}

function AdminDashboard({ transactions, inventory, expenses }: { transactions: Transaction[], inventory: InventoryItem[], expenses: Expense[], key?: string }) {
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | 'today' | 'month' | 'custom'>('7d');
  const [customStartDate, setCustomStartDate] = useState<string>(format(subDays(new Date(), 7), 'yyyy-MM-dd'));
  const [customEndDate, setCustomEndDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [selectedProduct, setSelectedProduct] = useState<string>('');
  
  const today = startOfDay(new Date());
  const thisWeek = startOfWeek(new Date(), { weekStartsOn: 1 });
  const thisMonth = startOfMonth(new Date());

  const getRange = () => {
    let start = today;
    let end = new Date();
    
    switch (timeRange) {
      case 'today': 
        start = today; 
        break;
      case '7d': 
        start = subDays(new Date(), 7); 
        break;
      case '30d': 
        start = subDays(new Date(), 30); 
        break;
      case 'month': 
        start = thisMonth; 
        break;
      case 'custom':
        start = startOfDay(new Date(customStartDate));
        end = new Date(customEndDate);
        end.setHours(23, 59, 59, 999);
        break;
      default: 
        start = subDays(new Date(), 7);
    }
    return { start, end };
  };

  const { start: startDate, end: endDate } = getRange();

  const filteredTransactions = transactions.filter(tx => 
    tx.timestamp && 
    isAfter(tx.timestamp.toDate(), startDate) && 
    !isAfter(tx.timestamp.toDate(), endDate)
  );

  const filteredExpenses = expenses.filter(ex => 
    ex.timestamp && 
    isAfter(ex.timestamp.toDate(), startDate) && 
    !isAfter(ex.timestamp.toDate(), endDate)
  );

  // Totals for the selected period
  const totalSales = filteredTransactions
    .filter(tx => tx.type === 'sale')
    .reduce((sum, tx) => sum + tx.totalAmount, 0);

  const totalExpenses = filteredExpenses.reduce((sum, ex) => sum + ex.amount, 0);

  const totalDeliveriesQty = filteredTransactions
    .filter(tx => tx.type === 'delivery')
    .reduce((sum, tx) => sum + tx.items.reduce((s, i) => s + i.quantity, 0), 0);

  const totalDeliveriesCost = filteredTransactions
    .filter(tx => tx.type === 'delivery')
    .reduce((sum, tx) => sum + tx.items.reduce((s, i) => {
      const currentPrice = inventory.find(inv => inv.id === i.itemId)?.pricePerUnit || 0;
      const price = i.price || currentPrice;
      return s + (price * i.quantity);
    }, 0), 0);

  const totalSpoilageQty = filteredTransactions
    .filter(tx => tx.type === 'spoilage')
    .reduce((sum, tx) => sum + tx.items.reduce((s, i) => s + i.quantity, 0), 0);

  const totalSpoilageCost = filteredTransactions
    .filter(tx => tx.type === 'spoilage')
    .reduce((sum, tx) => sum + tx.items.reduce((s, i) => {
      const currentPrice = inventory.find(inv => inv.id === i.itemId)?.pricePerUnit || 0;
      const price = i.price || currentPrice;
      return s + (price * i.quantity);
    }, 0), 0);

  const netProfit = totalSales - totalExpenses - totalSpoilageCost;

  // Today's stats for the top cards (kept for quick glance)
  const todaySales = transactions
    .filter(tx => tx.type === 'sale' && tx.timestamp && isAfter(tx.timestamp.toDate(), today))
    .reduce((sum, tx) => sum + tx.totalAmount, 0);

  const todayExpenses = expenses
    .filter(ex => ex.timestamp && isAfter(ex.timestamp.toDate(), today))
    .reduce((sum, ex) => sum + ex.amount, 0);

  const cashOnHand = todaySales - todayExpenses;

  const weekSales = transactions
    .filter(tx => tx.type === 'sale' && tx.timestamp && isAfter(tx.timestamp.toDate(), thisWeek))
    .reduce((sum, tx) => sum + tx.totalAmount, 0);

  const todayDeliveries = transactions
    .filter(tx => tx.type === 'delivery' && tx.timestamp && isAfter(tx.timestamp.toDate(), today))
    .reduce((sum, tx) => sum + tx.items.reduce((s, i) => s + i.quantity, 0), 0);

  const todaySpoilage = transactions
    .filter(tx => tx.type === 'spoilage' && tx.timestamp && isAfter(tx.timestamp.toDate(), today))
    .reduce((sum, tx) => sum + tx.items.reduce((s, i) => s + i.quantity, 0), 0);

  // Dynamic Chart data based on timeRange
  const getChartDays = () => {
    let days = 7;
    if (timeRange === '30d' || timeRange === 'month') days = 30;
    if (timeRange === 'custom') {
      const diffTime = Math.abs(endDate.getTime() - startDate.getTime());
      days = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      if (days > 90) days = 90; // Cap at 90 days for performance
    }
    
    return Array.from({ length: days }).map((_, i) => {
      const date = subDays(endDate, (days - 1) - i);
      const dayStart = startOfDay(date);
      const dayEnd = new Date(dayStart);
      dayEnd.setHours(23, 59, 59, 999);
      return { date, dayStart, dayEnd, name: format(date, days > 7 ? 'MMM d' : 'EEE') };
    });
  };

  const chartDays = getChartDays();

  // Sales Trend Data
  const salesTrendData = chartDays.map(day => {
    const daySales = transactions
      .filter(tx => tx.type === 'sale' && tx.timestamp && isAfter(tx.timestamp.toDate(), day.dayStart) && !isAfter(tx.timestamp.toDate(), day.dayEnd))
      .reduce((sum, tx) => sum + tx.totalAmount, 0);
    return { name: day.name, sales: daySales };
  });

  // Delivery Trend Data
  const deliveryTrendData = chartDays.map(day => {
    const dayDeliveries = transactions
      .filter(tx => tx.type === 'delivery' && tx.timestamp && isAfter(tx.timestamp.toDate(), day.dayStart) && !isAfter(tx.timestamp.toDate(), day.dayEnd))
      .reduce((sum, tx) => sum + tx.items.reduce((s, i) => s + i.quantity, 0), 0);
    return { name: day.name, deliveries: dayDeliveries };
  });

  // Spoilage Trend Data
  const spoilageTrendData = chartDays.map(day => {
    const daySpoilage = transactions
      .filter(tx => tx.type === 'spoilage' && tx.timestamp && isAfter(tx.timestamp.toDate(), day.dayStart) && !isAfter(tx.timestamp.toDate(), day.dayEnd))
      .reduce((sum, tx) => sum + tx.items.reduce((s, i) => s + i.quantity, 0), 0);
    return { name: day.name, spoilage: daySpoilage };
  });

  // Expense Trend Data
  const expenseTrendData = chartDays.map(day => {
    const dayExpenses = expenses
      .filter(ex => ex.timestamp && isAfter(ex.timestamp.toDate(), day.dayStart) && !isAfter(ex.timestamp.toDate(), day.dayEnd))
      .reduce((sum, ex) => sum + ex.amount, 0);
    return { name: day.name, expenses: dayExpenses };
  });

  // Net Profit Trend Data
  const profitTrendData = chartDays.map(day => {
    const daySales = transactions
      .filter(tx => tx.type === 'sale' && tx.timestamp && isAfter(tx.timestamp.toDate(), day.dayStart) && !isAfter(tx.timestamp.toDate(), day.dayEnd))
      .reduce((sum, tx) => sum + tx.totalAmount, 0);
    const dayExpenses = expenses
      .filter(ex => ex.timestamp && isAfter(ex.timestamp.toDate(), day.dayStart) && !isAfter(ex.timestamp.toDate(), day.dayEnd))
      .reduce((sum, ex) => sum + ex.amount, 0);
    const daySpoilageCost = transactions
      .filter(tx => tx.type === 'spoilage' && tx.timestamp && isAfter(tx.timestamp.toDate(), day.dayStart) && !isAfter(tx.timestamp.toDate(), day.dayEnd))
      .reduce((sum, tx) => sum + tx.items.reduce((s, i) => {
        const currentPrice = inventory.find(inv => inv.id === i.itemId)?.pricePerUnit || 0;
        const price = i.price || currentPrice;
        return s + (price * i.quantity);
      }, 0), 0);
    return { name: day.name, profit: daySales - dayExpenses - daySpoilageCost };
  });

  // Spoilage Reasons Breakdown (Filtered)
  const spoilageByReason = filteredTransactions
    .filter(tx => tx.type === 'spoilage')
    .reduce((acc: Record<string, number>, tx) => {
      const reason = tx.reason || 'Unknown';
      acc[reason] = (acc[reason] || 0) + tx.items.reduce((s, i) => s + i.quantity, 0);
      return acc;
    }, {});

  const spoilageReasonData = Object.entries(spoilageByReason).map(([name, value]) => ({ name, value }));

  // Spoilage by Item Breakdown (Filtered)
  const spoilageByItem = filteredTransactions
    .filter(tx => tx.type === 'spoilage')
    .reduce((acc: Record<string, number>, tx) => {
      tx.items.forEach(item => {
        acc[item.itemName] = (acc[item.itemName] || 0) + item.quantity;
      });
      return acc;
    }, {});

  const spoilageItemData = Object.entries(spoilageByItem)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);

  // Product Sales Breakdown (Filtered)
  const productSales = filteredTransactions
    .filter(tx => tx.type === 'sale')
    .reduce((acc: Record<string, { amount: number, units: number }>, tx) => {
      tx.items.forEach(item => {
        if (!acc[item.itemName]) acc[item.itemName] = { amount: 0, units: 0 };
        acc[item.itemName].amount += (item.price * item.quantity);
        acc[item.itemName].units += item.totalBaseUnits || item.quantity;
      });
      return acc;
    }, {});

  const productSalesData = Object.entries(productSales)
    .map(([name, data]) => ({ name, value: data.amount, units: data.units }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 10);

  // Product Spoilage Breakdown (Filtered)
  const productSpoilage = filteredTransactions
    .filter(tx => tx.type === 'spoilage')
    .reduce((acc: Record<string, { units: number, cost: number }>, tx) => {
      tx.items.forEach(item => {
        if (!acc[item.itemName]) acc[item.itemName] = { units: 0, cost: 0 };
        acc[item.itemName].units += item.quantity;
        const currentPrice = inventory.find(i => i.id === item.itemId)?.pricePerUnit || 0;
        const price = item.price || currentPrice;
        acc[item.itemName].cost += (price * item.quantity);
      });
      return acc;
    }, {});

  const productSpoilageData = Object.entries(productSpoilage)
    .map(([name, data]) => ({ name, units: data.units, cost: data.cost }))
    .sort((a, b) => b.units - a.units);

  // Product Delivery Breakdown (Filtered)
  const productDeliveries = filteredTransactions
    .filter(tx => tx.type === 'delivery')
    .reduce((acc: Record<string, { units: number, cost: number }>, tx) => {
      tx.items.forEach(item => {
        if (!acc[item.itemName]) acc[item.itemName] = { units: 0, cost: 0 };
        acc[item.itemName].units += item.quantity;
        const currentPrice = inventory.find(i => i.id === item.itemId)?.pricePerUnit || 0;
        const price = item.price || currentPrice;
        acc[item.itemName].cost += (price * item.quantity);
      });
      return acc;
    }, {});

  const productDeliveryData = Object.entries(productDeliveries)
    .map(([name, data]) => ({ name, units: data.units, cost: data.cost }))
    .sort((a, b) => b.units - a.units);

  // Expense Breakdown (Filtered)
  const expensesByType = filteredExpenses.reduce((acc: Record<string, number>, ex) => {
    acc[ex.type] = (acc[ex.type] || 0) + ex.amount;
    return acc;
  }, {});

  const expensesByTypeData = Object.entries(expensesByType).map(([name, value]) => ({ name, value }));

  const expensesByReason = filteredExpenses.reduce((acc: Record<string, number>, ex) => {
    acc[ex.reason] = (acc[ex.reason] || 0) + ex.amount;
    return acc;
  }, {});

  const expensesByReasonData = Object.entries(expensesByReason)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 10);

  useEffect(() => {
    if (!selectedProduct && productSalesData.length > 0) {
      setSelectedProduct(productSalesData[0].name);
    }
  }, [productSalesData, selectedProduct]);

  const selectedProductDailyData = chartDays.map(day => {
    const daySales = transactions
      .filter(tx => tx.type === 'sale' && tx.timestamp && isAfter(tx.timestamp.toDate(), day.dayStart) && !isAfter(tx.timestamp.toDate(), day.dayEnd));
    
    let units = 0;
    let amount = 0;
    daySales.forEach(tx => {
      tx.items.forEach(item => {
        if (item.itemName === selectedProduct) {
          units += item.totalBaseUnits || item.quantity;
          amount += (item.price * item.quantity);
        }
      });
    });
    return { name: day.name, units, amount };
  });

  // Top 4 Products Trends
  const topProducts = productSalesData.slice(0, 4).map(p => p.name);
  const topProductsTrendData = topProducts.map(productName => {
    const dailyData = chartDays.map(day => {
      const daySales = transactions
        .filter(tx => tx.type === 'sale' && tx.timestamp && isAfter(tx.timestamp.toDate(), day.dayStart) && !isAfter(tx.timestamp.toDate(), day.dayEnd));
      
      let amount = 0;
      let units = 0;
      daySales.forEach(tx => {
        tx.items.forEach(item => {
          if (item.itemName === productName) {
            amount += (item.price * item.quantity);
            units += item.totalBaseUnits || item.quantity;
          }
        });
      });
      return { name: day.name, amount, units };
    });
    return { productName, data: dailyData };
  });

  const COLORS = ['#f97316', '#3b82f6', '#10b981', '#ef4444', '#8b5cf6', '#f59e0b'];

  const generateTestData = async () => {
    if (!confirm('This will add 30 days of test data to the dashboard. Continue?')) return;
    
    try {
      // 1. Create Sample Inventory if empty
      let currentInventory = [...inventory];
      if (currentInventory.length === 0) {
        const sampleItems = [
          { name: 'Egg Pie', unitType: 'Plates', unitsPerBulk: 8, pricePerUnit: 50, totalStock: 100 },
          { name: 'Pan de Sal', unitType: 'Piece', unitsPerBulk: 1, pricePerUnit: 5, totalStock: 500 },
          { name: 'Chocolate Cake', unitType: 'Plates', unitsPerBulk: 10, pricePerUnit: 80, totalStock: 50 },
          { name: 'Brownies', unitType: 'Layers', unitsPerBulk: 12, pricePerUnit: 40, totalStock: 120 },
          { name: 'Ensaymada', unitType: 'Piece', unitsPerBulk: 1, pricePerUnit: 35, totalStock: 80 }
        ];
        
        for (const item of sampleItems) {
          const docRef = await addDoc(collection(db, 'inventory'), {
            ...item,
            lastRestocked: serverTimestamp()
          });
          currentInventory.push({ id: docRef.id, ...item } as any);
        }
      }

      // 2. Generate Transactions for last 30 days
      const batch = writeBatch(db);
      const now = new Date();
      
      for (let i = 29; i >= 0; i--) {
        const date = subDays(now, i);
        // Random sales (5-12 per day)
        const numSales = Math.floor(Math.random() * 8) + 5;
        for (let s = 0; s < numSales; s++) {
          const item = currentInventory[Math.floor(Math.random() * currentInventory.length)];
          const isBulk = Math.random() > 0.8 && item.unitsPerBulk > 1;
          const quantity = isBulk ? 1 : Math.floor(Math.random() * 5) + 1;
          const price = isBulk ? (item.pricePerUnit * item.unitsPerBulk) : item.pricePerUnit;
          const totalBaseUnits = isBulk ? (quantity * item.unitsPerBulk) : quantity;
          
          const txRef = doc(collection(db, 'transactions'));
          batch.set(txRef, {
            type: 'sale',
            items: [{
              itemId: item.id,
              itemName: item.name,
              quantity,
              price,
              unitName: isBulk ? item.unitType : getSellUnitName(item.unitType as any),
              isBulk,
              totalBaseUnits
            }],
            totalAmount: price * quantity,
            timestamp: Timestamp.fromDate(date),
            userId: auth.currentUser?.uid || 'system'
          });
        }

        // Random deliveries (1 every 3 days)
        if (i % 3 === 0) {
          const item = currentInventory[Math.floor(Math.random() * currentInventory.length)];
          const bulkQty = Math.floor(Math.random() * 5) + 5;
          const totalBaseUnits = bulkQty * item.unitsPerBulk;
          
          const txRef = doc(collection(db, 'transactions'));
          batch.set(txRef, {
            type: 'delivery',
            items: [{
              itemId: item.id,
              itemName: item.name,
              quantity: bulkQty,
              unitName: item.unitType,
              price: 0,
              totalBaseUnits
            }],
            totalAmount: 0,
            timestamp: Timestamp.fromDate(date),
            userId: auth.currentUser?.uid || 'system'
          });
        }

        // Random spoilage (1 every 6 days)
        if (i % 6 === 0) {
          const item = currentInventory[Math.floor(Math.random() * currentInventory.length)];
          const qty = Math.floor(Math.random() * 3) + 1;
          
          const txRef = doc(collection(db, 'transactions'));
          batch.set(txRef, {
            type: 'spoilage',
            items: [{
              itemId: item.id,
              itemName: item.name,
              quantity: qty,
              unitName: getSellUnitName(item.unitType as any),
              price: 0,
              totalBaseUnits: qty
            }],
            totalAmount: 0,
            timestamp: Timestamp.fromDate(date),
            userId: auth.currentUser?.uid || 'system',
            reason: ['Expired', 'Damaged', 'Quality Issue'][Math.floor(Math.random() * 3)]
          });
        }
      }

      await batch.commit();

      // 3. Generate some sample expenses for today
      const expenseBatch = writeBatch(db);
      const sampleExpenses = [
        { reason: 'Electricity Bill', amount: 1500, type: 'Business' },
        { reason: 'Flour Supply', amount: 800, type: 'Business' },
        { reason: 'Lunch', amount: 150, type: 'Personal' }
      ];

      for (const ex of sampleExpenses) {
        const exRef = doc(collection(db, 'expenses'));
        expenseBatch.set(exRef, {
          ...ex,
          timestamp: serverTimestamp(),
          userId: auth.currentUser?.uid || 'system'
        });
      }
      await expenseBatch.commit();

      alert('30 days of test data and sample expenses generated successfully! The dashboard will now reflect these trends.');
    } catch (err) {
      console.error(err);
      alert('Error generating test data');
    }
  };

  const exportReport = () => {
    const headers = ['Date', 'Type', 'Items', 'Total Amount', 'Reason/Notes'];
    const rows = filteredTransactions.map(tx => [
      tx.timestamp ? format(tx.timestamp.toDate(), 'yyyy-MM-dd HH:mm:ss') : 'N/A',
      tx.type.toUpperCase(),
      tx.items.map(i => `${i.itemName} (x${i.quantity})`).join('; '),
      tx.totalAmount.toLocaleString(),
      tx.reason || ''
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `bakery_report_${timeRange}_${format(new Date(), 'yyyy-MM-dd')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Header with Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-2xl font-bold text-gray-900">Analytics Dashboard</h3>
          <p className="text-gray-500">Overview of bakery performance and inventory health.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={generateTestData}
            className="flex items-center gap-2 bg-orange-50 px-4 py-2 rounded-xl border border-orange-100 shadow-sm text-sm font-medium text-orange-700 hover:bg-orange-100 transition-colors"
          >
            <Plus size={18} />
            Seed Test Data
          </button>
          <button
            onClick={exportReport}
            className="flex items-center gap-2 bg-white px-4 py-2 rounded-xl border border-gray-200 shadow-sm text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <Download size={18} className="text-gray-400" />
            Export Report
          </button>
          <div className="flex items-center gap-3 bg-white p-1 rounded-xl border border-gray-200 shadow-sm">
            <div className="pl-3 text-gray-400">
              <Calendar size={18} />
            </div>
            <select 
              value={timeRange}
              onChange={(e) => setTimeRange(e.target.value as any)}
              className="bg-transparent border-none text-sm font-medium focus:ring-0 pr-8 py-2 cursor-pointer"
            >
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="month">This Month</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>
          {timeRange === 'custom' && (
            <div className="flex items-center gap-2 bg-white p-1 rounded-xl border border-gray-200 shadow-sm">
              <input 
                type="date" 
                value={customStartDate} 
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="bg-transparent border-none text-xs font-medium focus:ring-0 px-2 py-1"
              />
              <span className="text-gray-400 text-xs">to</span>
              <input 
                type="date" 
                value={customEndDate} 
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="bg-transparent border-none text-xs font-medium focus:ring-0 px-2 py-1"
              />
            </div>
          )}
        </div>
      </div>

      {/* Filtered Period Summary */}
      <Card className="p-6 bg-gradient-to-br from-orange-50 to-white border-orange-100">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
            <TrendingUp size={20} className="text-orange-600" />
            Period Summary: {format(startDate, 'MMM d')} - {format(endDate, 'MMM d')}
          </h3>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <div className="space-y-1">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Total Sales</p>
            <p className="text-xl font-black text-orange-600">₱{totalSales.toLocaleString()}</p>
          </div>
          <div className="space-y-1">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Total Expenses</p>
            <p className="text-xl font-black text-blue-600">₱{totalExpenses.toLocaleString()}</p>
          </div>
          <div className="space-y-1">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Net Profit</p>
            <p className={cn("text-xl font-black", netProfit >= 0 ? "text-green-600" : "text-red-600")}>
              ₱{netProfit.toLocaleString()}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Total Deliveries</p>
            <p className="text-xl font-black text-gray-900">{totalDeliveriesQty.toLocaleString()} units</p>
            <p className="text-[10px] text-gray-400">Est. Cost: ₱{totalDeliveriesCost.toLocaleString()}</p>
          </div>
          <div className="space-y-1">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Total Spoilage</p>
            <p className="text-xl font-black text-red-600">₱{totalSpoilageCost.toLocaleString()}</p>
            <p className="text-xs text-gray-500 font-bold">({totalSpoilageQty.toLocaleString()} Units)</p>
          </div>
        </div>
      </Card>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard 
          title="Cash on Hand (Today)" 
          value={`₱${cashOnHand.toLocaleString()}`} 
          icon={<DollarSign size={20} />} 
          trend={`Exp: ₱${todayExpenses.toLocaleString()}`}
          color="orange"
        />
        <StatCard 
          title="Today's Sales" 
          value={`₱${todaySales.toLocaleString()}`} 
          icon={<TrendingUp size={20} />} 
          trend={`${weekSales > 0 ? ((todaySales / (weekSales / 7)) * 100).toFixed(0) : 0}% of avg`}
          color="blue"
        />
        <StatCard 
          title="Today's Deliveries" 
          value={todayDeliveries.toString()} 
          icon={<Truck size={20} />} 
          color="green"
        />
        <StatCard 
          title="Today's Spoilage" 
          value={todaySpoilage.toString()} 
          icon={<Trash2 size={20} />} 
          color="red"
        />
      </div>

      {/* Spoilage & Delivery Detailed Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Spoilage Analysis */}
        <Card className="p-6 border-red-100">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-bold text-gray-900">Spoilage Analysis</h3>
              <p className="text-sm text-gray-500">Detailed breakdown of spoiled items for the selected period.</p>
            </div>
            <div className="p-2 bg-red-50 text-red-600 rounded-lg">
              <Trash2 size={20} />
            </div>
          </div>
          <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
            {productSpoilageData.length === 0 ? (
              <div className="text-center py-12">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-gray-50 text-gray-300 mb-3">
                  <Trash2 size={24} />
                </div>
                <p className="text-gray-400 italic text-sm">No spoilage recorded for this period.</p>
              </div>
            ) : (
              productSpoilageData.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-100 hover:border-red-200 transition-colors">
                  <div>
                    <p className="font-bold text-gray-900">{item.name}</p>
                    <p className="text-xs text-gray-500 font-medium">{item.units.toLocaleString()} units lost</p>
                  </div>
                  <div className="text-right">
                    <p className="font-black text-red-600">₱{item.cost.toLocaleString()}</p>
                    <p className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">Loss Value</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Delivery Analysis */}
        <Card className="p-6 border-green-100">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-bold text-gray-900">Delivery Analysis</h3>
              <p className="text-sm text-gray-500">Detailed breakdown of incoming stock for the selected period.</p>
            </div>
            <div className="p-2 bg-green-50 text-green-600 rounded-lg">
              <Truck size={20} />
            </div>
          </div>
          <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
            {productDeliveryData.length === 0 ? (
              <div className="text-center py-12">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-gray-50 text-gray-300 mb-3">
                  <Truck size={24} />
                </div>
                <p className="text-gray-400 italic text-sm">No deliveries recorded for this period.</p>
              </div>
            ) : (
              productDeliveryData.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-100 hover:border-green-200 transition-colors">
                  <div>
                    <p className="font-bold text-gray-900">{item.name}</p>
                    <p className="text-xs text-gray-500 font-medium">{item.units.toLocaleString()} bulk units received</p>
                  </div>
                  <div className="text-right">
                    <p className="font-black text-green-600">₱{item.cost.toLocaleString()}</p>
                    <p className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">Est. Value</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Expenses Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Expenses by Type */}
        <Card className="p-6 border-purple-100">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-bold text-gray-900">Expenses by Type</h3>
              <p className="text-sm text-gray-500">Business vs Personal spending.</p>
            </div>
            <div className="p-2 bg-purple-50 text-purple-600 rounded-lg">
              <LucidePieChart size={20} />
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={expensesByTypeData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {expensesByTypeData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={index === 0 ? '#8b5cf6' : '#ec4899'} />
                  ))}
                </Pie>
                <Tooltip 
                  formatter={(value: number) => `₱${value.toLocaleString()}`}
                  contentStyle={{ backgroundColor: '#fff', border: 'none', borderRadius: '8px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
                <Legend verticalAlign="bottom" height={36}/>
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Top Expenses */}
        <Card className="p-6 border-purple-100">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-bold text-gray-900">Top Expenses</h3>
              <p className="text-sm text-gray-500">Highest spending categories.</p>
            </div>
            <div className="p-2 bg-purple-50 text-purple-600 rounded-lg">
              <DollarSign size={20} />
            </div>
          </div>
          <div className="space-y-4 max-h-[250px] overflow-y-auto pr-2 custom-scrollbar">
            {expensesByReasonData.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-gray-400 italic text-sm">No expenses recorded for this period.</p>
              </div>
            ) : (
              expensesByReasonData.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between p-3 bg-gray-50 rounded-xl border border-gray-100">
                  <p className="font-bold text-gray-900 text-sm">{item.name}</p>
                  <p className="font-black text-purple-600">₱{item.value.toLocaleString()}</p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Financial Performance Trend */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Financial Performance Trend</h3>
            <p className="text-sm text-gray-500">Revenue, Expenses, and Net Profit over time.</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full bg-orange-500" />
              <span className="text-xs font-medium text-gray-600">Sales</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full bg-purple-500" />
              <span className="text-xs font-medium text-gray-600">Expenses</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full bg-green-500" />
              <span className="text-xs font-medium text-gray-600">Net Profit</span>
            </div>
          </div>
        </div>
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartDays.map((day, idx) => ({
              name: day.name,
              sales: salesTrendData[idx].sales,
              expenses: expenseTrendData[idx].expenses,
              profit: profitTrendData[idx].profit
            }))}>
              <defs>
                <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f97316" stopOpacity={0.1}/>
                  <stop offset="95%" stopColor="#f97316" stopOpacity={0}/>
                </linearGradient>
                <linearGradient id="colorExpenses" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.1}/>
                  <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/>
                </linearGradient>
                <linearGradient id="colorProfit" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22c55e" stopOpacity={0.1}/>
                  <stop offset="95%" stopColor="#22c55e" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
              <Tooltip 
                formatter={(value: number) => `₱${value.toLocaleString()}`}
                contentStyle={{ backgroundColor: '#fff', border: 'none', borderRadius: '8px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
              />
              <Area type="monotone" dataKey="sales" stroke="#f97316" strokeWidth={2} fillOpacity={1} fill="url(#colorSales)" />
              <Area type="monotone" dataKey="expenses" stroke="#8b5cf6" strokeWidth={2} fillOpacity={1} fill="url(#colorExpenses)" />
              <Area type="monotone" dataKey="profit" stroke="#22c55e" strokeWidth={2} fillOpacity={1} fill="url(#colorProfit)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Product Sales Breakdown */}
      <Card className="p-6">
        <div className="mb-6">
          <h3 className="text-lg font-bold text-gray-900">Product Sales Breakdown</h3>
          <p className="text-sm text-gray-500">Revenue generated per product for the selected period.</p>
        </div>
        <div className="h-[400px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart 
              data={productSalesData} 
              layout="vertical" 
              margin={{ left: 60, right: 30, top: 10, bottom: 10 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#f1f5f9" />
              <XAxis type="number" hide />
              <YAxis 
                dataKey="name" 
                type="category" 
                axisLine={false} 
                tickLine={false} 
                tick={{ fontSize: 12, fill: '#64748b' }}
                width={150}
              />
              <Tooltip 
                formatter={(value: number, name: string, props: any) => {
                  if (name === 'value') return [`₱${value.toLocaleString()}`, 'Revenue'];
                  return [value, name];
                }}
                labelFormatter={(label) => `Product: ${label}`}
                contentStyle={{ backgroundColor: '#fff', border: 'none', borderRadius: '8px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
              />
              <Bar dataKey="value" fill="#3b82f6" radius={[0, 4, 4, 0]} barSize={24} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Top Products Trends Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {topProductsTrendData.map((product, idx) => (
          <Card key={product.productName} className="p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-lg font-bold text-gray-900">{product.productName}</h3>
                <p className="text-sm text-gray-500">Individual sales trend.</p>
              </div>
              <div className="text-right">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Total Revenue</p>
                <p className="text-lg font-bold text-orange-600">
                  ₱{product.data.reduce((sum, d) => sum + d.amount, 0).toLocaleString()}
                </p>
              </div>
            </div>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={product.data}>
                  <defs>
                    <linearGradient id={`colorProduct-${idx}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={COLORS[idx % COLORS.length]} stopOpacity={0.1}/>
                      <stop offset="95%" stopColor={COLORS[idx % COLORS.length]} stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" hide />
                  <YAxis hide />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#fff', border: 'none', borderRadius: '8px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                    formatter={(value: number) => [`₱${value.toLocaleString()}`, 'Revenue']}
                  />
                  <Area 
                    type="monotone" 
                    dataKey="amount" 
                    stroke={COLORS[idx % COLORS.length]} 
                    strokeWidth={2} 
                    fillOpacity={1} 
                    fill={`url(#colorProduct-${idx})`} 
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>
        ))}
      </div>

      {/* Daily Product Performance (Detailed) */}
      <Card className="p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Detailed Product Analysis</h3>
            <p className="text-sm text-gray-500">Units sold and revenue trends for any product.</p>
          </div>
          <div className="flex items-center gap-3 bg-gray-50 px-3 py-2 rounded-xl border border-gray-200">
            <Package size={18} className="text-gray-400" />
            <select 
              value={selectedProduct}
              onChange={(e) => setSelectedProduct(e.target.value)}
              className="bg-transparent border-none text-sm font-medium focus:ring-0 pr-8 py-0 cursor-pointer"
            >
              {productSalesData.map(p => (
                <option key={p.name} value={p.name}>{p.name}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="h-[400px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={selectedProductDailyData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
              <defs>
                <linearGradient id="colorSelectedProduct" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.1}/>
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                </linearGradient>
                <linearGradient id="colorSelectedUnits" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.1}/>
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
              <YAxis yAxisId="left" orientation="left" stroke="#3b82f6" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} label={{ value: 'Revenue (₱)', angle: -90, position: 'insideLeft', offset: 0, style: { fontSize: 12, fill: '#3b82f6' } }} />
              <YAxis yAxisId="right" orientation="right" stroke="#10b981" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} label={{ value: 'Units Sold', angle: 90, position: 'insideRight', offset: 0, style: { fontSize: 12, fill: '#10b981' } }} />
              <Tooltip 
                contentStyle={{ backgroundColor: '#fff', border: 'none', borderRadius: '8px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                formatter={(value: number, name: string) => {
                  if (name === 'amount') return [`₱${value.toLocaleString()}`, 'Revenue'];
                  if (name === 'units') return [value, 'Units Sold'];
                  return [value, name];
                }}
              />
              <Legend verticalAlign="top" align="right" height={36} />
              <Area yAxisId="left" type="monotone" dataKey="amount" name="amount" stroke="#3b82f6" strokeWidth={2} fillOpacity={1} fill="url(#colorSelectedProduct)" />
              <Area yAxisId="right" type="monotone" dataKey="units" name="units" stroke="#10b981" strokeWidth={2} fillOpacity={1} fill="url(#colorSelectedUnits)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Delivery Analytics */}
        <Card className="p-6">
          <div className="mb-6">
            <h3 className="text-lg font-bold text-gray-900">Delivery Volume</h3>
            <p className="text-sm text-gray-500">Total units received per day.</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={deliveryTrendData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#fff', border: 'none', borderRadius: '8px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                  cursor={{ fill: '#f8fafc' }}
                />
                <Bar dataKey="deliveries" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Spoilage Trend */}
        <Card className="p-6">
          <div className="mb-6">
            <h3 className="text-lg font-bold text-gray-900">Spoilage Trend</h3>
            <p className="text-sm text-gray-500">Units lost per day.</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={spoilageTrendData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#fff', border: 'none', borderRadius: '8px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                  cursor={{ fill: '#f8fafc' }}
                />
                <Bar dataKey="spoilage" fill="#ef4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Spoilage Reasons */}
        <Card className="p-6">
          <div className="mb-6">
            <h3 className="text-lg font-bold text-gray-900">Spoilage Reasons</h3>
            <p className="text-sm text-gray-500">Breakdown of why items are being spoiled.</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={spoilageReasonData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {spoilageReasonData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ backgroundColor: '#fff', border: 'none', borderRadius: '8px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
                <Legend verticalAlign="bottom" height={36}/>
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Top Spoiled Items */}
        <Card className="p-6">
          <div className="mb-6">
            <h3 className="text-lg font-bold text-gray-900">Top Spoiled Items</h3>
            <p className="text-sm text-gray-500">Items with the highest loss volume.</p>
          </div>
          <div className="space-y-4">
            {spoilageItemData.length > 0 ? (
              spoilageItemData.map((item, i) => (
                <div key={i} className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-xs font-bold text-gray-500">
                      {i + 1}
                    </div>
                    <span className="text-sm font-medium text-gray-700">{item.name}</span>
                  </div>
                  <div className="flex items-center gap-4 flex-1 max-w-[200px] ml-4">
                    <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${(item.value / spoilageItemData[0].value) * 100}%` }}
                        className="h-full bg-red-500"
                      />
                    </div>
                    <span className="text-sm font-bold text-gray-900 w-12 text-right">{item.value}</span>
                  </div>
                </div>
              ))
            ) : (
              <div className="h-48 flex items-center justify-center text-gray-400 italic">
                No spoilage data recorded yet.
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function StatCard({ title, value, icon, trend, color }: { title: string, value: string, icon: React.ReactNode, trend?: string, color: 'blue' | 'green' | 'red' | 'orange' }) {
  const colors = {
    blue: 'bg-blue-50 text-blue-600',
    green: 'bg-green-50 text-green-600',
    red: 'bg-red-50 text-red-600',
    orange: 'bg-orange-50 text-orange-600'
  };

  return (
    <Card className="p-6">
      <div className="flex justify-between items-start mb-4">
        <div className={cn("p-3 rounded-xl", colors[color])}>
          {icon}
        </div>
        {trend && (
          <span className="text-xs font-medium text-gray-400">{trend}</span>
        )}
      </div>
      <p className="text-sm text-gray-500 font-medium">{title}</p>
      <p className="text-2xl font-bold text-gray-900 mt-1">{value}</p>
    </Card>
  );
}

// --- View Components ---

interface InventoryViewProps {
  inventory: InventoryItem[];
  role: Role;
  key?: string;
}

function InventoryView({ inventory, role }: InventoryViewProps) {
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);

  const handleEdit = (item: InventoryItem) => {
    setEditingItem(item);
    setShowModal(true);
  };

  const handleAdd = () => {
    setEditingItem(null);
    setShowModal(true);
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="space-y-6"
    >
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-2xl font-bold text-gray-900">Current Stock</h3>
          <p className="text-gray-500">Real-time inventory levels across all items.</p>
        </div>
        {role === 'admin' && (
          <Button onClick={handleAdd} className="gap-2">
            <Plus size={18} />
            Add New Item
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {inventory.map((item) => (
          <Card key={item.id} className="p-6 hover:border-orange-200 transition-colors group relative">
            {role === 'admin' && (
              <button 
                onClick={() => handleEdit(item)}
                className="absolute top-4 right-4 p-2 bg-gray-50 text-gray-400 hover:text-orange-600 hover:bg-orange-50 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
              >
                <Edit2 size={16} />
              </button>
            )}
            <div className="flex justify-between items-start mb-4">
              <div className="p-3 bg-orange-50 rounded-xl text-orange-600">
                <Package size={24} />
              </div>
              <div className="text-right pr-8">
                <p className="text-[10px] text-orange-600 font-bold uppercase tracking-wider mb-1">{item.category || 'Uncategorized'}</p>
                <p className="text-xs text-gray-400 uppercase font-bold tracking-wider">{item.unitType}</p>
                <p className="text-lg font-bold text-gray-900">₱{item.pricePerUnit.toFixed(2)}</p>
                <p className="text-[10px] text-gray-400">per {getSellUnitName(item.unitType).toLowerCase()}</p>
              </div>
            </div>
            <h4 className="text-lg font-bold text-gray-900 mb-1">{item.name}</h4>
            <div className="space-y-1 mb-4">
              {item.unitsPerBulk > 1 ? (
                <>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-black text-orange-600">{Math.floor(item.totalStock / item.unitsPerBulk)}</span>
                    <span className="text-sm text-gray-500 font-medium">{item.unitType}s</span>
                    <span className="text-2xl font-bold text-orange-400 ml-2">{item.totalStock % item.unitsPerBulk}</span>
                    <span className="text-sm text-gray-500 font-medium">{getSellUnitName(item.unitType).toLowerCase()}s</span>
                  </div>
                  <p className="text-[10px] text-gray-400 font-bold uppercase">Total: {item.totalStock} {getSellUnitName(item.unitType).toLowerCase()}s</p>
                </>
              ) : (
                <div className="flex items-end gap-2">
                  <span className="text-3xl font-black text-orange-600">{item.totalStock}</span>
                  <span className="text-sm text-gray-500 mb-1">{getSellUnitName(item.unitType).toLowerCase()}s left</span>
                </div>
              )}
            </div>
            
            <div className="space-y-2">
              <div className="flex justify-between text-xs text-gray-500">
                <span>Capacity</span>
                <span>{item.unitsPerBulk} {getSellUnitName(item.unitType).toLowerCase()}s / {item.unitType}</span>
              </div>
              <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                <div 
                  className={cn(
                    "h-full rounded-full transition-all",
                    item.totalStock < 10 ? "bg-red-500" : "bg-orange-500"
                  )}
                  style={{ width: `${Math.min((item.totalStock / (item.unitsPerBulk * 5)) * 100, 100)}%` }}
                />
              </div>
            </div>
          </Card>
        ))}
      </div>

      {showModal && (
        <InventoryModal 
          item={editingItem} 
          onClose={() => setShowModal(false)} 
        />
      )}
    </motion.div>
  );
}

function InventoryModal({ item, onClose }: { item: InventoryItem | null; onClose: () => void }) {
  const [name, setName] = useState(item?.name || '');
  const [category, setCategory] = useState(item?.category || CATEGORIES[0]);
  const [unitType, setUnitType] = useState<'Piece' | 'Layers' | 'Plates'>(item?.unitType || 'Piece');
  const [unitsPerBulk, setUnitsPerBulk] = useState(item?.unitsPerBulk || 1);
  const [pricePerUnit, setPricePerUnit] = useState(item?.pricePerUnit || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (item) {
        await updateDoc(doc(db, 'inventory', item.id), {
          name,
          category,
          unitType,
          unitsPerBulk,
          pricePerUnit,
          sellUnitName: getSellUnitName(unitType)
        });
      } else {
        await addDoc(collection(db, 'inventory'), {
          name,
          category,
          unitType,
          unitsPerBulk,
          totalStock: 0,
          pricePerUnit,
          sellUnitName: getSellUnitName(unitType),
          lastRestocked: serverTimestamp(),
        });
      }
      onClose();
    } catch (err) {
      handleFirestoreError(err, item ? OperationType.UPDATE : OperationType.CREATE, item ? `inventory/${item.id}` : 'inventory');
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
        <Card className="w-full max-w-md p-8">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-xl font-bold">{item ? 'Edit Inventory Item' : 'Add Inventory Item'}</h3>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={24} /></button>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="text-sm font-medium">Item Name</label>
              <Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Egg Pie" required />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Category</label>
              <select 
                className="w-full h-10 rounded-md border border-gray-200 bg-white px-3 py-2 text-sm"
                value={category}
                onChange={e => setCategory(e.target.value)}
              >
                {CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Bulk Unit Type</label>
              <select 
                className="w-full h-10 rounded-md border border-gray-200 bg-white px-3 py-2 text-sm"
                value={unitType}
                onChange={e => {
                  const val = e.target.value as any;
                  setUnitType(val);
                  if (val === 'Plates') {
                    setUnitsPerBulk(8);
                  } else if (val === 'Layers') {
                    setUnitsPerBulk(12);
                  } else {
                    setUnitsPerBulk(1);
                  }
                }}
              >
                <option value="Piece">Piece (Single Item)</option>
                <option value="Layers">Layers (Trays/Brownies)</option>
                <option value="Plates">Plates (Whole Pies/Cakes)</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-sm font-medium">Units per {unitType}</label>
                <Input type="number" value={unitsPerBulk} onChange={e => setUnitsPerBulk(Number(e.target.value))} required />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Price per {getSellUnitName(unitType)}</label>
                <Input type="number" step="0.01" value={pricePerUnit} onChange={e => setPricePerUnit(Number(e.target.value))} required />
              </div>
            </div>
            <Button type="submit" className="w-full py-6 text-lg">{item ? 'Save Changes' : 'Create Item'}</Button>
          </form>
        </Card>
      </motion.div>
    </div>
  );
}

interface POSViewProps {
  inventory: InventoryItem[];
  userId: string;
}

function POSView({ inventory, userId }: POSViewProps) {
  const [cart, setCart] = useState<{ item: InventoryItem; quantity: number; isBulk: boolean }[]>([]);
  const [success, setSuccess] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const filteredInventory = inventory.filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const addToCart = (item: InventoryItem, isBulk: boolean = false) => {
    const requiredStock = isBulk ? item.unitsPerBulk : 1;
    if (item.totalStock < requiredStock) return;

    setCart(prev => {
      const existing = prev.find(c => c.item.id === item.id && c.isBulk === isBulk);
      if (existing) {
        const currentTotalInCart = prev
          .filter(c => c.item.id === item.id)
          .reduce((sum, c) => sum + (c.quantity * (c.isBulk ? c.item.unitsPerBulk : 1)), 0);
        
        if (currentTotalInCart + requiredStock > item.totalStock) return prev;
        
        return prev.map(c => (c.item.id === item.id && c.isBulk === isBulk) ? { ...c, quantity: c.quantity + 1 } : c);
      }
      return [...prev, { item, quantity: 1, isBulk }];
    });
  };

  const removeFromCart = (itemId: string, isBulk: boolean) => {
    setCart(prev => prev.filter(c => !(c.item.id === itemId && c.isBulk === isBulk)));
  };

  const updateQuantity = (itemId: string, isBulk: boolean, newQuantity: number) => {
    setCart(prev => prev.map(c => {
      if (c.item.id === itemId && c.isBulk === isBulk) {
        const otherItemsInCart = prev
          .filter(ci => ci.item.id === itemId && ci.isBulk !== isBulk)
          .reduce((sum, ci) => sum + (ci.quantity * (ci.isBulk ? ci.item.unitsPerBulk : 1)), 0);
        
        const unitSize = isBulk ? c.item.unitsPerBulk : 1;
        const maxQty = Math.floor((c.item.totalStock - otherItemsInCart) / unitSize);
        
        const validatedQty = Math.max(1, Math.min(newQuantity, maxQty));
        return { ...c, quantity: validatedQty };
      }
      return c;
    }));
  };

  const getItemPrice = (c: { item: InventoryItem; isBulk: boolean }) => {
    if (c.isBulk) {
      return c.item.pricePerUnit * c.item.unitsPerBulk;
    }
    return c.item.pricePerUnit;
  };

  const total = cart.reduce((sum, c) => sum + (getItemPrice(c) * c.quantity), 0);

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    try {
      const transactionData = {
        type: 'sale',
        items: cart.map(c => ({
          itemId: c.item.id,
          itemName: c.item.name,
          quantity: c.quantity,
          price: getItemPrice(c),
          unitName: c.isBulk ? c.item.unitType : c.item.sellUnitName,
          isBulk: c.isBulk,
          totalBaseUnits: c.isBulk ? (c.quantity * c.item.unitsPerBulk) : c.quantity
        })),
        totalAmount: total,
        timestamp: serverTimestamp(),
        userId
      };

      await addDoc(collection(db, 'transactions'), transactionData);

      // Update inventory
      for (const c of cart) {
        const deduction = c.isBulk ? (c.quantity * c.item.unitsPerBulk) : c.quantity;
        try {
          await updateDoc(doc(db, 'inventory', c.item.id), {
            totalStock: increment(-deduction)
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `inventory/${c.item.id}`);
        }
      }

      setCart([]);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'transactions');
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }} 
      animate={{ opacity: 1 }} 
      className="grid grid-cols-1 lg:grid-cols-3 gap-8 h-full"
    >
      <div className="lg:col-span-2 space-y-6 overflow-y-auto pr-2">
        <div className="flex flex-col gap-4">
          <div className="flex justify-between items-center">
            <h3 className="text-2xl font-bold">Select Items</h3>
            {success && (
              <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-2 text-green-600 font-medium">
                <CheckCircle2 size={20} />
                Sale Recorded!
              </motion.div>
            )}
          </div>
          
          <div className="flex flex-col md:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <Input 
                value={search} 
                onChange={e => setSearch(e.target.value)} 
                placeholder="Search items..." 
                className="pl-10"
              />
            </div>
            <div className="flex gap-2 overflow-x-auto pb-2 md:pb-0">
              <button
                onClick={() => setSelectedCategory('All')}
                className={cn(
                  "px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap",
                  selectedCategory === 'All' ? "bg-orange-600 text-white" : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
                )}
              >
                All
              </button>
              {CATEGORIES.map(cat => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={cn(
                    "px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap",
                    selectedCategory === cat ? "bg-orange-600 text-white" : "bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredInventory.map(item => (
            <div 
              key={item.id}
              className={cn(
                "p-4 rounded-xl border bg-white transition-all relative group flex flex-col justify-between",
                item.totalStock <= 0 ? "opacity-60 grayscale" : "hover:shadow-md border-gray-100"
              )}
            >
              <div>
                <p className="text-xs text-gray-400 font-bold uppercase mb-1">{item.name}</p>
                <div className="flex justify-between items-start mb-4">
                  <div className="text-xs text-gray-500 font-medium">
                    {item.unitsPerBulk > 1 ? (
                      <p>{Math.floor(item.totalStock / item.unitsPerBulk)} {item.unitType}s + {item.totalStock % item.unitsPerBulk} {getSellUnitName(item.unitType)}s</p>
                    ) : (
                      <p>{item.totalStock} {getSellUnitName(item.unitType)}s left</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {/* Unit Sale Button */}
                <button
                  onClick={() => addToCart(item, false)}
                  disabled={item.totalStock <= 0}
                  className="flex items-center justify-between p-2 rounded-lg bg-orange-50 text-orange-700 hover:bg-orange-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <div className="flex flex-col items-start">
                    <span className="text-[10px] font-bold uppercase">1 {getSellUnitName(item.unitType)}</span>
                    <span className="text-sm font-bold">₱{item.pricePerUnit.toFixed(2)}</span>
                  </div>
                  <Plus size={16} />
                </button>

                {/* Bulk Sale Button (if applicable) */}
                {item.unitsPerBulk > 1 && (
                  <button
                    onClick={() => addToCart(item, true)}
                    disabled={item.totalStock < item.unitsPerBulk}
                    className="flex items-center justify-between p-2 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <div className="flex flex-col items-start">
                      <span className="text-[10px] font-bold uppercase">1 {item.unitType} ({item.unitsPerBulk} {getSellUnitName(item.unitType)}s)</span>
                      <span className="text-sm font-bold">₱{(item.pricePerUnit * item.unitsPerBulk).toFixed(2)}</span>
                    </div>
                    <Plus size={16} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <Card className="flex flex-col h-full max-h-[calc(100vh-12rem)]">
        <div className="p-6 border-b border-gray-100">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <ShoppingBag size={20} className="text-orange-600" />
            Current Order
          </h3>
        </div>
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-400 space-y-2">
              <ShoppingBag size={48} strokeWidth={1} />
              <p>Your cart is empty</p>
            </div>
          ) : (
            cart.map((c, idx) => (
              <div key={`${c.item.id}-${c.isBulk}`} className="flex justify-between items-center group">
                <div className="flex-1">
                  <p className="text-sm font-bold text-gray-900">
                    {c.item.name} 
                    <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 uppercase">
                      {c.isBulk ? c.item.unitType : getSellUnitName(c.item.unitType)}
                    </span>
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <input 
                      type="number" 
                      min="1" 
                      value={c.quantity}
                      onChange={(e) => updateQuantity(c.item.id, c.isBulk, parseInt(e.target.value) || 1)}
                      className="w-16 h-7 text-xs border border-gray-200 rounded-md px-2 focus:ring-1 focus:ring-orange-500 focus:outline-none"
                    />
                    <span className="text-xs text-gray-500">
                      x ₱{getItemPrice(c).toFixed(2)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <p className="text-sm font-bold">₱{(getItemPrice(c) * c.quantity).toFixed(2)}</p>
                  <button onClick={() => removeFromCart(c.item.id, c.isBulk)} className="text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all">
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
        <div className="p-6 bg-gray-50 border-t border-gray-100 space-y-4">
          <div className="flex justify-between items-center text-lg font-bold">
            <span>Total</span>
            <span className="text-orange-600">₱{total.toFixed(2)}</span>
          </div>
          <Button 
            onClick={handleCheckout} 
            disabled={cart.length === 0} 
            className="w-full py-6 text-lg"
          >
            Complete Sale
          </Button>
        </div>
      </Card>
    </motion.div>
  );
}

interface DeliveryViewProps {
  inventory: InventoryItem[];
  userId: string;
}

function DeliveryView({ inventory, userId }: DeliveryViewProps) {
  const [selectedItem, setSelectedItem] = useState<string>('');
  const [units, setUnits] = useState(1);
  const [success, setSuccess] = useState(false);

  const handleDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    const item = inventory.find(i => i.id === selectedItem);
    if (!item) return;

    const totalAdded = units * item.unitsPerBulk;

    try {
      await addDoc(collection(db, 'transactions'), {
        type: 'delivery',
        items: [{
          itemId: item.id,
          itemName: item.name,
          quantity: units,
          unitName: item.unitType,
          price: item.pricePerUnit,
          totalBaseUnits: totalAdded
        }],
        totalAmount: 0,
        timestamp: serverTimestamp(),
        userId
      });

      try {
        await updateDoc(doc(db, 'inventory', item.id), {
          totalStock: increment(totalAdded),
          lastRestocked: serverTimestamp()
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `inventory/${item.id}`);
      }

      setUnits(1);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'transactions');
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl mx-auto">
      <Card className="p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-3 bg-green-50 text-green-600 rounded-xl">
            <Truck size={24} />
          </div>
          <div>
            <h3 className="text-xl font-bold">Log New Delivery</h3>
            <p className="text-sm text-gray-500">Add incoming stock to the inventory.</p>
          </div>
        </div>

        <form onSubmit={handleDelivery} className="space-y-6">
          <div className="space-y-2">
            <label className="text-sm font-medium">Select Item</label>
            <select 
              className="w-full h-12 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm focus:ring-2 focus:ring-orange-500"
              value={selectedItem}
              onChange={e => setSelectedItem(e.target.value)}
              required
            >
              <option value="">Choose an item...</option>
              {inventory.map(item => (
                <option key={item.id} value={item.id}>{item.name} ({item.unitType})</option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Number of {selectedItem ? (inventory.find(i => i.id === selectedItem)?.unitType || 'Units') : 'Units'} Delivered</label>
            <div className="flex items-center gap-4">
              <Input 
                type="number" 
                min="1" 
                value={units} 
                onChange={e => setUnits(Number(e.target.value))} 
                className="h-12 text-lg font-bold"
                required 
              />
              <div className="text-sm text-gray-500 whitespace-nowrap">
                = {selectedItem ? (inventory.find(i => i.id === selectedItem)?.unitsPerBulk || 0) * units : 0} total {selectedItem ? (getSellUnitName(inventory.find(i => i.id === selectedItem)?.unitType as any) || 'units') : 'units'}
              </div>
            </div>
          </div>

          <Button type="submit" className="w-full py-6 text-lg">Record Delivery</Button>
          
          {success && (
            <div className="flex items-center justify-center gap-2 text-green-600 font-medium bg-green-50 p-4 rounded-lg">
              <CheckCircle2 size={20} />
              Delivery logged successfully!
            </div>
          )}
        </form>
      </Card>
    </motion.div>
  );
}

interface SpoilageViewProps {
  inventory: InventoryItem[];
  userId: string;
}

function SpoilageView({ inventory, userId }: SpoilageViewProps) {
  const [selectedItem, setSelectedItem] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState<string>('Expired');
  const [success, setSuccess] = useState(false);

  const handleSpoilage = async (e: React.FormEvent) => {
    e.preventDefault();
    const item = inventory.find(i => i.id === selectedItem);
    if (!item) return;

    if (quantity > item.totalStock) {
      alert(`Cannot log more spoilage than current stock (${item.totalStock} ${getSellUnitName(item.unitType)}s)`);
      return;
    }

    try {
      await addDoc(collection(db, 'transactions'), {
        type: 'spoilage',
        items: [{
          itemId: item.id,
          itemName: item.name,
          quantity: quantity,
          unitName: getSellUnitName(item.unitType),
          price: item.pricePerUnit,
          totalBaseUnits: quantity
        }],
        totalAmount: 0,
        timestamp: serverTimestamp(),
        userId,
        reason
      });

      try {
        await updateDoc(doc(db, 'inventory', item.id), {
          totalStock: increment(-quantity)
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `inventory/${item.id}`);
      }

      setQuantity(1);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'transactions');
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl mx-auto">
      <Card className="p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="p-3 bg-red-50 text-red-600 rounded-xl">
            <Trash2 size={24} />
          </div>
          <div>
            <h3 className="text-xl font-bold">Log Spoilage</h3>
            <p className="text-sm text-gray-500">Record items that are no longer sellable.</p>
          </div>
        </div>

        <form onSubmit={handleSpoilage} className="space-y-6">
          <div className="space-y-2">
            <label className="text-sm font-medium">Select Item</label>
            <select 
              className="w-full h-12 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm focus:ring-2 focus:ring-orange-500"
              value={selectedItem}
              onChange={e => setSelectedItem(e.target.value)}
              required
            >
              <option value="">Choose an item...</option>
              {inventory.map(item => (
                <option key={item.id} value={item.id}>{item.name} (Current: {item.totalStock} {getSellUnitName(item.unitType)}s)</option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Quantity Spoiled ({selectedItem ? (getSellUnitName(inventory.find(i => i.id === selectedItem)?.unitType as any) || 'units') : 'units'})</label>
            <Input 
              type="number" 
              min="1" 
              max={selectedItem ? inventory.find(i => i.id === selectedItem)?.totalStock : undefined}
              value={quantity} 
              onChange={e => setQuantity(Number(e.target.value))} 
              className="h-12 text-lg font-bold"
              required 
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Reason for Spoilage</label>
            <select 
              className="w-full h-12 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm focus:ring-2 focus:ring-orange-500"
              value={reason}
              onChange={e => setReason(e.target.value)}
              required
            >
              <option value="Expired">Expired</option>
              <option value="Damaged">Damaged</option>
              <option value="Quality Issue">Quality Issue</option>
              <option value="Dropped/Spilled">Dropped/Spilled</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <Button variant="danger" type="submit" className="w-full py-6 text-lg">Record Spoilage</Button>
          
          {success && (
            <div className="flex items-center justify-center gap-2 text-red-600 font-medium bg-red-50 p-4 rounded-lg">
              <CheckCircle2 size={20} />
              Spoilage logged successfully!
            </div>
          )}
        </form>
      </Card>
    </motion.div>
  );
}

interface ExpensesViewProps {
  expenses: Expense[];
  userId: string;
  role: Role;
}

function ExpensesView({ expenses, userId, role }: ExpensesViewProps) {
  const [amount, setAmount] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [type, setType] = useState<'Personal' | 'Business'>('Business');
  const [success, setSuccess] = useState(false);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (role !== 'admin') return;
    if (!amount || !reason) return;

    try {
      await addDoc(collection(db, 'expenses'), {
        amount: Number(amount),
        reason,
        type,
        timestamp: serverTimestamp(),
        userId
      });
      setAmount('');
      setReason('');
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'expenses');
    }
  };

  const today = startOfDay(new Date());
  const todayExpenses = expenses.filter(ex => ex.timestamp && isSameDay(ex.timestamp.toDate(), today));
  const totalTodayExpenses = todayExpenses.reduce((sum, ex) => sum + ex.amount, 0);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h3 className="text-2xl font-bold">Expenses Management</h3>
          <p className="text-gray-500">Track business and personal expenses.</p>
        </div>
      </div>

      {role === 'admin' && (
        <Card className="p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-3 bg-orange-50 text-orange-600 rounded-xl">
              <DollarSign size={24} />
            </div>
            <div>
              <h3 className="text-xl font-bold">Add New Expense</h3>
              <p className="text-sm text-gray-500">Recorded expenses will be deducted from cash on hand.</p>
            </div>
          </div>

          <form onSubmit={handleAddExpense} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium">Amount (₱)</label>
                <Input 
                  type="number" 
                  step="0.01" 
                  value={amount} 
                  onChange={e => setAmount(e.target.value)} 
                  placeholder="0.00"
                  required 
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Expense Type</label>
                <select 
                  className="w-full h-12 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm focus:ring-2 focus:ring-orange-500"
                  value={type}
                  onChange={e => setType(e.target.value as any)}
                >
                  <option value="Business">Business Expense</option>
                  <option value="Personal">Personal Expense</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Reason / Note (Required)</label>
              <Input 
                value={reason} 
                onChange={e => setReason(e.target.value)} 
                placeholder="e.g. Electricity bill, Flour supply, etc."
                required 
              />
            </div>

            <Button type="submit" className="w-full py-6 text-lg">Record Expense</Button>
            
            {success && (
              <div className="flex items-center justify-center gap-2 text-green-600 font-medium bg-green-50 p-4 rounded-lg">
                <CheckCircle2 size={20} />
                Expense recorded successfully!
              </div>
            )}
          </form>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="p-6 bg-red-50 border-red-100">
          <p className="text-xs text-red-600 font-bold uppercase tracking-wider mb-1">Today's Total Expenses</p>
          <p className="text-3xl font-black text-red-700">₱{totalTodayExpenses.toFixed(2)}</p>
          <p className="text-[10px] text-red-400 mt-1">Resets daily at midnight</p>
        </Card>
      </div>

      <Card>
        <div className="p-6 border-b border-gray-100">
          <h4 className="font-bold">Recent Expenses</h4>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Type</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Reason</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Amount</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Date & Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {expenses.map(ex => (
                <tr key={ex.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4">
                    <span className={cn(
                      "px-2 py-1 rounded-full text-[10px] font-bold uppercase",
                      ex.type === 'Business' ? "bg-blue-50 text-blue-600" : "bg-purple-50 text-purple-600"
                    )}>
                      {ex.type}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-sm text-gray-900 font-medium">{ex.reason}</p>
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-sm font-bold text-red-600">-₱{ex.amount.toFixed(2)}</p>
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-sm text-gray-500">
                      {ex.timestamp ? format(ex.timestamp.toDate(), 'MMM d, h:mm a') : 'Pending...'}
                    </p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {expenses.length === 0 && (
            <div className="p-12 text-center text-gray-400">
              No expenses recorded yet.
            </div>
          )}
        </div>
      </Card>
    </motion.div>
  );
}

interface HistoryViewProps {
  transactions: Transaction[];
  expenses: Expense[];
}

function HistoryView({ transactions, expenses }: HistoryViewProps) {
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  // Combine transactions and expenses into a unified history list
  const combinedHistory = [
    ...transactions.map(tx => ({ ...tx, historyType: 'transaction' as const })),
    ...expenses.map(ex => ({ 
      id: ex.id, 
      type: 'expense' as const, 
      totalAmount: ex.amount, 
      timestamp: ex.timestamp, 
      userId: ex.userId,
      reason: ex.reason,
      expenseType: ex.type,
      items: [], // Expenses don't have items in the same way
      historyType: 'expense' as const 
    }))
  ].sort((a, b) => {
    const timeA = a.timestamp?.toDate().getTime() || 0;
    const timeB = b.timestamp?.toDate().getTime() || 0;
    return timeB - timeA;
  });

  const filteredHistory = combinedHistory.filter(item => {
    // Type Filter
    if (typeFilter !== 'all' && item.type !== typeFilter) return false;

    // Date Filter
    if (item.timestamp) {
      const itemDate = item.timestamp.toDate();
      const now = new Date();

      if (dateFilter === 'custom') {
        if (startDate) {
          const s = startOfDay(new Date(startDate));
          if (isAfter(s, itemDate) && !isSameDay(s, itemDate)) return false;
        }
        if (endDate) {
          const e = new Date(endDate);
          e.setHours(23, 59, 59, 999);
          if (isAfter(itemDate, e)) return false;
        }
      } else if (dateFilter === 'today') {
        if (!isSameDay(itemDate, now)) return false;
      } else if (dateFilter === '7d') {
        if (!isAfter(itemDate, subDays(now, 7))) return false;
      } else if (dateFilter === '30d') {
        if (!isAfter(itemDate, subDays(now, 30))) return false;
      }
    }

    return true;
  });

  const totalFilteredAmount = filteredHistory.reduce((sum, item) => sum + item.totalAmount, 0);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-2xl font-bold">History Log</h3>
          <p className="text-gray-500">Recent sales, deliveries, spoilage, and expenses.</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          {/* Type Filter */}
          <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-xl border border-gray-200 shadow-sm">
            <Package size={16} className="text-gray-400" />
            <select 
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="bg-transparent border-none text-sm font-medium focus:ring-0 pr-8 py-0 cursor-pointer"
            >
              <option value="all">All Types</option>
              <option value="sale">Sales</option>
              <option value="delivery">Deliveries</option>
              <option value="spoilage">Spoilage</option>
              <option value="expense">Expenses</option>
            </select>
          </div>

          {/* Date Range Preset */}
          <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-xl border border-gray-200 shadow-sm">
            <Calendar size={16} className="text-gray-400" />
            <select 
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="bg-transparent border-none text-sm font-medium focus:ring-0 pr-8 py-0 cursor-pointer"
            >
              <option value="all">All Time</option>
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>

          {/* Custom Date Inputs */}
          {dateFilter === 'custom' && (
            <div className="flex items-center gap-2 animate-in fade-in slide-in-from-right-2 duration-200">
              <Input 
                type="date" 
                value={startDate} 
                onChange={e => setStartDate(e.target.value)}
                className="w-40 h-10 text-xs"
              />
              <span className="text-gray-400 text-xs">to</span>
              <Input 
                type="date" 
                value={endDate} 
                onChange={e => setEndDate(e.target.value)}
                className="w-40 h-10 text-xs"
              />
            </div>
          )}
        </div>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 bg-orange-50 border-orange-100">
          <p className="text-xs text-orange-600 font-bold uppercase tracking-wider mb-1">Filtered Total</p>
          <p className="text-2xl font-black text-orange-700">₱{totalFilteredAmount.toFixed(2)}</p>
          <p className="text-[10px] text-orange-400 mt-1">{filteredHistory.length} records</p>
        </Card>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Type</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Details</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Total</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-wider">Date & Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredHistory.map(item => (
                <tr key={item.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4">
                    <span className={cn(
                      "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold uppercase",
                      item.type === 'sale' ? "bg-blue-50 text-blue-600" :
                      item.type === 'delivery' ? "bg-green-50 text-green-600" :
                      item.type === 'spoilage' ? "bg-red-50 text-red-600" :
                      "bg-purple-50 text-purple-600"
                    )}>
                      {item.type === 'sale' && <ShoppingBag size={12} />}
                      {item.type === 'delivery' && <Truck size={12} />}
                      {item.type === 'spoilage' && <Trash2 size={12} />}
                      {item.type === 'expense' && <DollarSign size={12} />}
                      {item.type}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="space-y-1">
                      {item.type === 'expense' ? (
                        <>
                          <p className="text-sm text-gray-900 font-medium">{item.reason}</p>
                          <p className="text-[10px] font-medium text-purple-500 uppercase tracking-wider bg-purple-50 px-1.5 py-0.5 rounded inline-block">
                            Category: {(item as any).expenseType}
                          </p>
                        </>
                      ) : (
                        item.items.map((it, i) => (
                          <p key={i} className="text-sm text-gray-900">
                            {it.itemName} <span className="text-gray-400">x{it.quantity} {it.unitName || 'units'}</span>
                          </p>
                        ))
                      )}
                      {item.type === 'spoilage' && item.reason && (
                        <p className="text-[10px] font-medium text-red-500 uppercase tracking-wider bg-red-50 px-1.5 py-0.5 rounded inline-block">
                          Reason: {item.reason}
                        </p>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-sm font-bold text-gray-900">
                      {item.totalAmount > 0 ? `₱${item.totalAmount.toFixed(2)}` : '-'}
                    </p>
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-sm text-gray-500">
                      {item.timestamp ? format(item.timestamp.toDate(), 'MMM d, h:mm a') : 'Pending...'}
                    </p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredHistory.length === 0 && (
            <div className="p-12 text-center text-gray-400">
              No records found for the selected filters.
            </div>
          )}
        </div>
      </Card>
    </motion.div>
  );
}
