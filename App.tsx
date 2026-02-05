
import React, { useState, useEffect, useMemo } from 'react';
import { Transaction, TransactionType, Shop, TransactionCategory } from './types';
import { parseUnstructuredTransaction } from './services/geminiService';
import { supabase } from './lib/supabase';
import Auth from './components/Auth';
import StatCard from './components/StatCard';
import TransactionTable from './components/TransactionTable';

type Tab = 'dashboard' | 'input' | 'history' | 'settings';

interface PendingAction {
  id: string;
  type: 'delete' | 'edit' | 'reset_all';
  itemType: 'transaction' | 'shop' | 'category' | 'all';
  data?: any;
}

const App: React.FC = () => {
  const [session, setSession] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [shops, setShops] = useState<Shop[]>([]);
  const [categories, setCategories] = useState<TransactionCategory[]>([]);
  
  const [userInput, setUserInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [entryMode, setEntryMode] = useState<'manual' | 'ai' | 'quick_hawalat'>('manual');
  const [isLoadingData, setIsLoadingData] = useState(true);

  const [newShopName, setNewShopName] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryType, setNewCategoryType] = useState<TransactionType>(TransactionType.INCOME);

  // Password Protection State
  const [savedDeletePassword, setSavedDeletePassword] = useState<string>('1234'); 
  const [currentPassInput, setCurrentPassInput] = useState<string>('');
  const [newPassInput, setNewPassInput] = useState<string>('');
  
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [enteredPassword, setEnteredPassword] = useState('');
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  // Edit Modal State
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editFormData, setEditFormData] = useState<any>(null);

  // Manual Entry State
  const [manualEntry, setManualEntry] = useState({
    date: new Date().toISOString().split('T')[0],
    shop_name: '',
    categoryId: '',
    voucher_number: '',
    amount: '',
    description: ''
  });
  
  // Dashboard Filters
  const [dashStartDate, setDashStartDate] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]);
  const [dashEndDate, setDashEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [dashShowAllTime, setDashShowAllTime] = useState(true);

  // History Filters
  const [histStartDate, setHistStartDate] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]);
  const [histEndDate, setHistEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [histFilterShop, setHistFilterShop] = useState('All');
  const [histFilterCategory, setHistFilterCategory] = useState('All');
  const [histShowAllTime, setHistShowAllTime] = useState(true);

  const MAIN_CASH_ACCOUNT = "মেইন ক্যাশ (হাওয়ালাত)";

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });
    return () => subscription.unsubscribe();
  }, []);

  const fetchData = async () => {
    if (!session) return;
    setIsLoadingData(true);
    try {
      const [txRes, shopRes, catRes, settingsRes] = await Promise.all([
        supabase.from('transactions').select('*').order('date', { ascending: false }),
        supabase.from('shops').select('*'),
        supabase.from('categories').select('*'),
        supabase.from('user_settings').select('delete_password').eq('user_id', session.user.id).maybeSingle()
      ]);

      if (txRes.data) setTransactions(txRes.data);
      if (shopRes.data) setShops(shopRes.data);
      if (catRes.data) setCategories(catRes.data);
      
      if (settingsRes.data && settingsRes.data.delete_password) {
        setSavedDeletePassword(String(settingsRes.data.delete_password).trim());
      }

      const existingShops = shopRes.data || [];
      if (existingShops.length === 0 || !existingShops.some(s => s.name === MAIN_CASH_ACCOUNT)) {
        const toInsert = [];
        if (existingShops.length === 0) toInsert.push({ name: 'মেইন ব্রাঞ্চ', user_id: session.user.id });
        if (!existingShops.some(s => s.name === MAIN_CASH_ACCOUNT)) toInsert.push({ name: MAIN_CASH_ACCOUNT, user_id: session.user.id });
        await supabase.from('shops').insert(toInsert);
        const fresh = await supabase.from('shops').select('*');
        if (fresh.data) setShops(fresh.data);
      }

      if (catRes.data?.length === 0) {
        const defaultCats = [
          { name: 'বিক্রি', type: TransactionType.INCOME, user_id: session.user.id },
          { name: 'খরচ', type: TransactionType.EXPENSE, user_id: session.user.id },
          { name: 'হাওয়ালাত গ্রহণ', type: TransactionType.INCOME, user_id: session.user.id },
          { name: 'হাওয়ালাত প্রদান', type: TransactionType.EXPENSE, user_id: session.user.id }
        ];
        await supabase.from('categories').insert(defaultCats);
        const fresh = await supabase.from('categories').select('*');
        if (fresh.data) setCategories(fresh.data);
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsLoadingData(false);
    }
  };

  useEffect(() => { fetchData(); }, [session]);

  const initiateAction = (id: string, type: 'delete' | 'edit' | 'reset_all', itemType: 'transaction' | 'shop' | 'category' | 'all', data?: any) => {
    setPendingAction({ id, type, itemType, data });
    setEnteredPassword('');
    setVerifyModalOpen(true);
  };

  const handleVerifiedAction = async () => {
    if (String(enteredPassword).trim() !== String(savedDeletePassword).trim()) {
      alert(`ভুল পাসওয়ার্ড! সঠিক পাসওয়ার্ড দিন।`);
      return;
    }
    if (!pendingAction) return;

    try {
      if (pendingAction.type === 'delete') {
        let res;
        if (pendingAction.itemType === 'transaction') res = await supabase.from('transactions').delete().eq('id', pendingAction.id);
        else if (pendingAction.itemType === 'shop') res = await supabase.from('shops').delete().eq('id', pendingAction.id);
        else if (pendingAction.itemType === 'category') res = await supabase.from('categories').delete().eq('id', pendingAction.id);
        
        if (res?.error) throw res.error;
        fetchData();
        setVerifyModalOpen(false);
        setPendingAction(null);
      } else if (pendingAction.type === 'edit') {
        setVerifyModalOpen(false);
        if (pendingAction.itemType === 'transaction') {
          setEditFormData({ ...pendingAction.data });
          setEditModalOpen(true);
        }
      } else if (pendingAction.type === 'reset_all') {
        const { error: tErr } = await supabase.from('transactions').delete().eq('user_id', session.user.id);
        if (tErr) throw tErr;
        alert('আপনার সব ডাটা সফলভাবে মুছে ফেলা হয়েছে।');
        fetchData();
        setVerifyModalOpen(false);
        setPendingAction(null);
        setActiveTab('dashboard');
      }
    } catch (err: any) { alert(err.message); }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { error } = await supabase.from('transactions').update({
        date: editFormData.date,
        shop_name: editFormData.shop_name,
        category: editFormData.category,
        voucher_number: editFormData.voucher_number,
        amount: Number(editFormData.amount),
        description: editFormData.description
      }).eq('id', editFormData.id);
      if (error) throw error;
      fetchData();
      setEditModalOpen(false);
    } catch (err: any) { alert(err.message); }
  };

  const handlePrint = (transaction: Transaction) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const isIncome = transaction.type === TransactionType.INCOME;
    const title = isIncome ? 'জমা রশিদ (Deposit Receipt)' : 'খরচ রশিদ (Expense Voucher)';
    const color = isIncome ? '#059669' : '#e11d48';

    printWindow.document.write(`
      <html>
        <head>
          <title>Invoice - ${transaction.voucher_number}</title>
          <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;700&display=swap" rel="stylesheet">
          <style>
            body { font-family: 'Hind Siliguri', sans-serif; padding: 40px; color: #334155; }
            .invoice-card { border: 2px solid #e2e8f0; padding: 30px; border-radius: 15px; max-width: 800px; margin: auto; }
            .header { border-bottom: 2px solid ${color}; padding-bottom: 20px; margin-bottom: 30px; display: flex; justify-content: space-between; align-items: center; }
            .header h1 { color: ${color}; margin: 0; font-size: 28px; }
            .meta { display: grid; grid-cols: 2; gap: 20px; margin-bottom: 40px; }
            .meta-item { display: flex; flex-direction: column; }
            .meta-label { font-size: 12px; font-weight: bold; color: #94a3b8; text-transform: uppercase; }
            .meta-value { font-size: 16px; font-weight: bold; }
            .table { width: 100%; border-collapse: collapse; margin-bottom: 40px; }
            .table th { text-align: left; padding: 12px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; font-size: 14px; }
            .table td { padding: 12px; border-bottom: 1px solid #f1f5f9; font-size: 15px; }
            .amount-section { text-align: right; margin-top: 20px; }
            .total-label { font-size: 18px; font-weight: bold; }
            .total-value { font-size: 24px; font-weight: 900; color: ${color}; }
            .footer { margin-top: 80px; display: flex; justify-content: space-between; }
            .sig { border-top: 1px solid #cbd5e1; width: 200px; text-align: center; padding-top: 5px; font-size: 14px; }
            @media print { .no-print { display: none; } }
          </style>
        </head>
        <body onload="window.print();window.close()">
          <div class="invoice-card">
            <div class="header">
              <div>
                <h1>CASH PRO</h1>
                <p style="margin: 5px 0 0 0; font-weight: bold; color: #64748b;">স্মার্ট বিজনেস ক্যাশ ম্যানেজার</p>
              </div>
              <div style="text-align: right;">
                <h2 style="margin: 0; font-size: 18px;">${title}</h2>
              </div>
            </div>
            
            <div style="display: flex; justify-content: space-between; margin-bottom: 30px;">
              <div class="meta-item">
                <span class="meta-label">দোকান / অ্যাকাউন্ট</span>
                <span class="meta-value">${transaction.shop_name}</span>
              </div>
              <div class="meta-item" style="text-align: right;">
                <span class="meta-label">তারিখ</span>
                <span class="meta-value">${transaction.date}</span>
              </div>
            </div>

            <div style="display: flex; justify-content: space-between; margin-bottom: 40px;">
              <div class="meta-item">
                <span class="meta-label">ভাউচার নম্বর</span>
                <span class="meta-value">#${transaction.voucher_number}</span>
              </div>
              <div class="meta-item" style="text-align: right;">
                <span class="meta-label">ক্যাটাগরি</span>
                <span class="meta-value">${transaction.category}</span>
              </div>
            </div>

            <table class="table">
              <thead>
                <tr>
                  <th>বিবরণ (Description)</th>
                  <th style="text-align: right;">পরিমাণ (Amount)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style="height: 100px; vertical-align: top;">${transaction.description || transaction.category}</td>
                  <td style="text-align: right; font-weight: bold;">৳${transaction.amount.toLocaleString()}</td>
                </tr>
              </tbody>
            </table>

            <div class="amount-section">
              <span class="total-label">মোট পরিমাণ: </span>
              <span class="total-value">৳${transaction.amount.toLocaleString()}</span>
            </div>

            <div class="footer">
              <div class="sig">গ্রাহকের স্বাক্ষর</div>
              <div class="sig">কর্তৃপক্ষের স্বাক্ষর</div>
            </div>
            
            <p style="text-align: center; font-size: 10px; color: #94a3b8; margin-top: 50px;">
              ধন্যবাদ, আমাদের সাথে থাকার জন্য। সিস্টেম জেনারেটেড ইনভয়েস।
            </p>
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // Function to print the entire filtered statement
  const handlePrintStatement = () => {
    const { filtered, totalInc, totalExp, balance } = historyStats;
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const shopName = histFilterShop === 'All' ? 'সব দোকান ও অ্যাকাউন্ট' : histFilterShop;
    const dateRange = histShowAllTime ? 'সব সময়' : `${histStartDate} হতে ${histEndDate}`;

    let tableRows = filtered.map(t => `
      <tr>
        <td>${t.date}</td>
        <td>${t.shop_name}</td>
        <td>
          <div style="font-weight: bold;">${t.category}</div>
          <div style="font-size: 10px; color: #666;">${t.description || ''}</div>
        </td>
        <td style="text-align: right; font-weight: bold; color: ${t.type === TransactionType.INCOME ? '#059669' : '#e11d48'}">
          ${t.type === TransactionType.INCOME ? '+' : '-'} ৳${t.amount.toLocaleString()}
        </td>
      </tr>
    `).join('');

    printWindow.document.write(`
      <html>
        <head>
          <title>Statement - ${shopName}</title>
          <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;700&display=swap" rel="stylesheet">
          <style>
            body { font-family: 'Hind Siliguri', sans-serif; padding: 20px; color: #1e293b; line-height: 1.5; }
            .container { max-width: 900px; margin: auto; border: 1px solid #e2e8f0; padding: 40px; border-radius: 8px; }
            .header { display: flex; justify-content: space-between; border-bottom: 3px solid #334155; padding-bottom: 20px; margin-bottom: 20px; }
            .header h1 { margin: 0; color: #4f46e5; font-size: 32px; letter-spacing: -1px; }
            .report-title { text-align: center; font-size: 20px; font-weight: 900; margin-bottom: 30px; text-decoration: underline; }
            .meta-info { display: flex; justify-content: space-between; margin-bottom: 30px; font-size: 14px; background: #f8fafc; padding: 15px; border-radius: 8px; }
            .table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
            .table th { background: #1e293b; color: white; text-align: left; padding: 12px; font-size: 12px; text-transform: uppercase; }
            .table td { padding: 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
            .summary { float: right; width: 300px; background: #f1f5f9; padding: 20px; border-radius: 12px; margin-top: 20px; }
            .summary-row { display: flex; justify-content: space-between; margin-bottom: 10px; font-size: 14px; }
            .final-balance { border-top: 2px solid #cbd5e1; pt: 10px; margin-top: 10px; font-weight: 900; font-size: 18px; color: #4f46e5; }
            @media print { body { padding: 0; } .container { border: none; width: 100%; max-width: 100%; } }
          </style>
        </head>
        <body onload="window.print();window.close()">
          <div class="container">
            <div class="header">
              <div>
                <h1>CASH PRO</h1>
                <p style="margin:0; font-weight:bold; color: #64748b;">Smart Business Accountant</p>
              </div>
              <div style="text-align: right;">
                <p style="margin:0; font-weight:bold;">অ্যাকাউন্ট স্টেটমেন্ট</p>
                <p style="margin:0; font-size:12px; color: #64748b;">জেনারেটেড: ${new Date().toLocaleString('bn-BD')}</p>
              </div>
            </div>

            <h2 class="report-title">লেনদেনের বিস্তারিত বিবরণী</h2>

            <div class="meta-info">
              <div>
                <strong>দোকান/অ্যাকাউন্ট:</strong> ${shopName}<br>
                <strong>ক্যাটাগরি:</strong> ${histFilterCategory === 'All' ? 'সব ক্যাটাগরি' : histFilterCategory}
              </div>
              <div style="text-align: right;">
                <strong>সময়কাল:</strong> ${dateRange}<br>
                <strong>মোট এন্ট্রি:</strong> ${filtered.length} টি
              </div>
            </div>

            <table class="table">
              <thead>
                <tr>
                  <th>তারিখ</th>
                  <th>দোকান</th>
                  <th>বিবরণ ও ক্যাটাগরি</th>
                  <th style="text-align: right;">পরিমাণ (৳)</th>
                </tr>
              </thead>
              <tbody>
                ${tableRows}
              </tbody>
            </table>

            <div style="clear: both;"></div>

            <div class="summary">
              <div class="summary-row">
                <span>মোট জমা (Sales/Income):</span>
                <span style="font-weight:bold; color:#059669;">৳${totalInc.toLocaleString()}</span>
              </div>
              <div class="summary-row">
                <span>মোট খরচ (Expenses):</span>
                <span style="font-weight:bold; color:#e11d48;">৳${totalExp.toLocaleString()}</span>
              </div>
              <div class="summary-row final-balance">
                <span>নিট ব্যালেন্স:</span>
                <span>৳${balance.toLocaleString()}</span>
              </div>
            </div>

            <div style="margin-top: 150px; display: flex; justify-content: space-between;">
              <div style="border-top: 1px solid #000; width: 150px; text-align: center; font-size: 12px; padding-top: 5px;">প্রস্তুতকারীর স্বাক্ষর</div>
              <div style="border-top: 1px solid #000; width: 150px; text-align: center; font-size: 12px; padding-top: 5px;">কর্তৃপক্ষের অনুমোদন</div>
            </div>

            <p style="text-align:center; font-size: 10px; color: #94a3b8; margin-top: 50px;">
              সিস্টেম জেনারেটেড রিপোর্ট। কোনো ঘষামাজা গ্রহণযোগ্য নয়।
            </p>
          </div>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handleUpdateAdminPassword = async () => {
    if (!currentPassInput.trim() || !newPassInput.trim()) {
      alert('সবগুলো ঘর পূরণ করুন।');
      return;
    }
    if (currentPassInput.trim() !== savedDeletePassword) {
      alert('বর্তমান পাসওয়ার্ডটি সঠিক নয়।');
      return;
    }
    
    try {
      const { error } = await supabase.from('user_settings').upsert({ 
        user_id: session.user.id, 
        delete_password: newPassInput.trim() 
      });
      if (error) throw error;
      setSavedDeletePassword(newPassInput.trim());
      setCurrentPassInput('');
      setNewPassInput('');
      alert('অ্যাডমিন পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে।');
    } catch (err: any) {
      alert('ত্রুটি: ' + err.message);
    }
  };

  const handleForgotAdminPassword = async () => {
    if (!confirm('আপনি কি নিশ্চিত যে অ্যাডমিন পাসওয়ার্ড রিসেট করে ডিফল্ট (1234) করতে চান?')) return;
    
    try {
      const { error } = await supabase.from('user_settings').upsert({ 
        user_id: session.user.id, 
        delete_password: '1234' 
      });
      if (error) throw error;
      setSavedDeletePassword('1234');
      alert('অ্যাডমিন পাসওয়ার্ড রিসেট করে ১২৩৪ (1234) করা হয়েছে।');
    } catch (err: any) {
      alert('ত্রুটি: ' + err.message);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedCat = categories.find(c => c.id === manualEntry.categoryId);
    if (!manualEntry.amount || !selectedCat) return;

    const newEntry = {
      date: manualEntry.date,
      shop_name: manualEntry.shop_name || (shops[0]?.name),
      category: selectedCat.name,
      voucher_number: manualEntry.voucher_number || 'N/A',
      type: selectedCat.type,
      amount: Number(manualEntry.amount),
      description: manualEntry.description || selectedCat.name,
      user_id: session.user.id
    };

    const { error } = await supabase.from('transactions').insert([newEntry]);
    if (!error) {
      fetchData();
      setActiveTab('history');
      setManualEntry({ ...manualEntry, amount: '', description: '', voucher_number: '' });
    }
  };

  const selectQuickHawalat = (type: 'taken' | 'given') => {
    const categoryName = type === 'taken' ? 'হাওয়ালাত গ্রহণ' : 'হাওয়ালাত প্রদান';
    const cat = categories.find(c => c.name === categoryName);
    
    setManualEntry({
      ...manualEntry,
      shop_name: MAIN_CASH_ACCOUNT,
      categoryId: cat?.id || '',
      description: type === 'taken' ? 'টাকা হাওয়ালাত নিলাম' : 'টাকা হাওয়ালাত দিলাম'
    });
    setEntryMode('manual');
  };

  const handleAISubmit = async () => {
    if (!userInput.trim()) return;
    setIsProcessing(true);
    try {
      const res = await parseUnstructuredTransaction(userInput, shops.map(s => s.name), categories.map(c => c.name));
      if (res && res.length > 0) {
        await supabase.from('transactions').insert(res.map((i: any) => ({ ...i, user_id: session.user.id })));
        fetchData();
        setUserInput('');
        setActiveTab('history');
      }
    } catch (err) { console.error(err); } finally { setIsProcessing(false); }
  };

  const dashboardStats = useMemo(() => {
    const filtered = transactions.filter(t => dashShowAllTime || (t.date >= dashStartDate && t.date <= dashEndDate));
    
    let totalInc = 0, totalExp = 0;
    filtered.forEach(t => t.type === TransactionType.INCOME ? totalInc += t.amount : totalExp += t.amount);

    let bizInc = 0, bizExp = 0;
    filtered.filter(t => t.shop_name !== MAIN_CASH_ACCOUNT).forEach(t => {
      t.type === TransactionType.INCOME ? bizInc += t.amount : bizExp += t.amount;
    });

    let hIn = 0, hOut = 0;
    filtered.filter(t => t.shop_name === MAIN_CASH_ACCOUNT).forEach(t => {
      t.type === TransactionType.INCOME ? hIn += t.amount : hOut += t.amount;
    });

    const shopSummaries = shops.filter(s => s.name !== MAIN_CASH_ACCOUNT).map(shop => {
      const shopTx = filtered.filter(t => t.shop_name === shop.name);
      let inc = 0, exp = 0;
      shopTx.forEach(t => t.type === TransactionType.INCOME ? inc += t.amount : exp += t.amount);
      return { name: shop.name, income: inc, expense: exp, balance: inc - exp };
    });

    return { totalInc, totalExp, balance: totalInc - totalExp, bizInc, bizExp, bizBalance: bizInc - bizExp, hIn, hOut, hBalance: hIn - hOut, shopSummaries };
  }, [transactions, shops, dashStartDate, dashEndDate, dashShowAllTime]);

  const historyStats = useMemo(() => {
    const filtered = transactions.filter(t => {
      const sMatch = histFilterShop === 'All' || t.shop_name === histFilterShop;
      const cMatch = histFilterCategory === 'All' || t.category === histFilterCategory;
      const dMatch = histShowAllTime || (t.date >= histStartDate && t.date <= histEndDate);
      return sMatch && cMatch && dMatch;
    });

    let totalInc = 0;
    let totalExp = 0;
    filtered.forEach(t => {
      if (t.type === TransactionType.INCOME) totalInc += t.amount;
      else totalExp += t.amount;
    });

    return { filtered, totalInc, totalExp, balance: totalInc - totalExp };
  }, [transactions, histFilterShop, histFilterCategory, histShowAllTime, histStartDate, histEndDate]);

  if (!session) return <Auth />;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#f8fafc]">
      {/* Admin Verify Modal */}
      {verifyModalOpen && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-[500] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-[2.5rem] shadow-2xl p-8 space-y-6 text-center animate-fade-in border border-slate-100">
            <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto text-2xl ${pendingAction?.type === 'reset_all' ? 'bg-rose-100 text-rose-600' : 'bg-indigo-100 text-indigo-600'}`}>
              <i className={pendingAction?.type === 'reset_all' ? "fas fa-exclamation-triangle" : "fas fa-lock"}></i>
            </div>
            <h3 className="text-2xl font-black text-slate-800">
              {pendingAction?.type === 'reset_all' ? 'সব ডাটা মুছে ফেলবেন?' : 'নিরাপত্তা যাচাই'}
            </h3>
            <p className="text-xs text-slate-400 font-bold">অ্যাডমিন পাসওয়ার্ড দিন</p>
            <input 
              type="password" 
              autoFocus 
              placeholder="পাসওয়ার্ড" 
              value={enteredPassword} 
              onChange={e => setEnteredPassword(e.target.value)} 
              onKeyDown={e => e.key === 'Enter' && handleVerifiedAction()} 
              className="w-full p-4 bg-slate-50 border-2 rounded-2xl text-center text-2xl font-black tracking-widest outline-none focus:border-indigo-500" 
            />
            <div className="grid grid-cols-2 gap-4">
              <button onClick={() => setVerifyModalOpen(false)} className="py-4 bg-slate-100 text-slate-600 rounded-xl font-black">বাতিল</button>
              <button onClick={handleVerifiedAction} className={`py-4 text-white rounded-xl font-black shadow-lg ${pendingAction?.type === 'reset_all' ? 'bg-rose-600' : 'bg-indigo-600'}`}>নিশ্চিত</button>
            </div>
          </div>
        </div>
      )}

      {/* Sidebar */}
      <aside className="w-full lg:w-64 bg-slate-900 text-white p-6 flex flex-col shadow-2xl z-[100]">
        <div className="mb-10 flex items-center gap-2">
           <div className="bg-indigo-600 p-2 rounded-lg shadow-lg shadow-indigo-500/20"><i className="fas fa-wallet text-white"></i></div>
           <h1 className="text-xl font-black tracking-tighter">CASH PRO</h1>
        </div>
        <nav className="space-y-1 flex-1">
          {['dashboard', 'input', 'history', 'settings'].map((tab) => (
            <button key={tab} onClick={() => setActiveTab(tab as Tab)} className={`w-full text-left px-4 py-3 rounded-xl capitalize font-bold transition-all ${activeTab === tab ? 'bg-indigo-600 shadow-xl' : 'hover:bg-slate-800 text-slate-400'}`}>
              <i className={`fas ${tab === 'dashboard' ? 'fa-th-large' : tab === 'input' ? 'fa-plus-circle' : tab === 'history' ? 'fa-history' : 'fa-cog'} mr-3 text-xs opacity-60`}></i>
              {tab === 'dashboard' ? 'ড্যাশবোর্ড' : tab === 'input' ? 'হিসাব যোগ' : tab === 'history' ? 'রেকর্ড' : 'সেটিংস'}
            </button>
          ))}
        </nav>
        <button onClick={() => supabase.auth.signOut()} className="mt-auto text-slate-500 text-sm font-bold hover:text-white flex items-center gap-2 pt-6 border-t border-slate-800 transition-colors">
          <i className="fas fa-sign-out-alt"></i> লগআউট
        </button>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 lg:p-8 overflow-y-auto">
        {isLoadingData ? (
          <div className="h-full flex items-center justify-center text-indigo-500"><i className="fas fa-spinner animate-spin text-3xl"></i></div>
        ) : (
          <div className="max-w-6xl mx-auto space-y-8 animate-fade-in">
            {activeTab === 'dashboard' && (
              <div className="space-y-8">
                {/* Dashboard Stats Header */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <h2 className="text-3xl font-black text-slate-800 tracking-tight">সার্বিক অবস্থা</h2>
                  <div className="flex bg-white p-1 rounded-xl shadow-sm border border-slate-100">
                    <button onClick={() => setDashShowAllTime(true)} className={`px-4 py-2 rounded-lg text-xs font-black transition-all ${dashShowAllTime ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500'}`}>সব সময়</button>
                    <button onClick={() => setDashShowAllTime(false)} className={`px-4 py-2 rounded-lg text-xs font-black transition-all ${!dashShowAllTime ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500'}`}>ফিল্টার</button>
                  </div>
                </div>

                {!dashShowAllTime && (
                  <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100 flex flex-wrap gap-4 animate-fade-in">
                    <div className="flex items-center gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase">শুরু:</label>
                      <input type="date" value={dashStartDate} onChange={e => setDashStartDate(e.target.value)} className="p-2 border rounded-lg text-xs font-bold bg-slate-50" />
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase">শেষ:</label>
                      <input type="date" value={dashEndDate} onChange={e => setDashEndDate(e.target.value)} className="p-2 border rounded-lg text-xs font-bold bg-slate-50" />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <StatCard title="মোট ক্যাশ ইন (জমা)" value={`৳${dashboardStats.totalInc.toLocaleString()}`} icon="fa-arrow-up" color="bg-emerald-500" />
                  <StatCard title="মোট ক্যাশ আউট (খরচ)" value={`৳${dashboardStats.totalExp.toLocaleString()}`} icon="fa-arrow-down" color="bg-rose-500" />
                  <div className="bg-slate-900 p-6 rounded-[2.5rem] shadow-2xl text-white flex items-center space-x-4">
                    <div className="bg-indigo-600 p-4 rounded-2xl text-white shadow-lg shadow-indigo-500/30"><i className="fas fa-money-check-alt text-2xl"></i></div>
                    <div>
                      <p className="text-sm text-slate-400 font-bold">নেট ক্যাশ ব্যালেন্স</p>
                      <h3 className="text-3xl font-black">৳{dashboardStats.balance.toLocaleString()}</h3>
                    </div>
                  </div>
                </div>

                {/* Hawalat (Loan) Tracker */}
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h3 className="text-xl font-black text-slate-800 flex items-center gap-2">
                      <i className="fas fa-hand-holding-usd text-amber-500"></i> হাওয়ালাত ও ঋণের হিসাব
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="bg-white p-6 rounded-3xl border-2 border-amber-50 shadow-sm flex flex-col justify-between">
                        <div>
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">হাওয়ালাত গ্রহণ (জমা)</p>
                          <p className="text-2xl font-black text-amber-600">৳{dashboardStats.hIn.toLocaleString()}</p>
                        </div>
                        <button onClick={() => selectQuickHawalat('taken')} className="mt-4 text-[10px] font-black text-amber-600 text-left hover:underline">টাকা হাওয়ালাত নিলাম +</button>
                    </div>
                    <div className="bg-white p-6 rounded-3xl border-2 border-amber-50 shadow-sm flex flex-col justify-between">
                        <div>
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">হাওয়ালাত প্রদান (খরচ)</p>
                          <p className="text-2xl font-black text-rose-500">৳{dashboardStats.hOut.toLocaleString()}</p>
                        </div>
                        <button onClick={() => selectQuickHawalat('given')} className="mt-4 text-[10px] font-black text-rose-600 text-left hover:underline">টাকা হাওয়ালাত দিলাম -</button>
                    </div>
                    <div className="bg-amber-50 p-6 rounded-3xl border border-amber-100 shadow-sm">
                        <p className="text-[10px] font-black text-slate-800 uppercase tracking-widest mb-1">নিট ঋণের অবস্থা</p>
                        <p className={`text-2xl font-black ${dashboardStats.hBalance >= 0 ? 'text-amber-700' : 'text-rose-700'}`}>
                            ৳{dashboardStats.hBalance.toLocaleString()}
                        </p>
                        <p className="text-[10px] text-slate-500 font-bold mt-1">
                            {dashboardStats.hBalance >= 0 ? 'পাওনা অপেক্ষা ঋণ বেশি' : 'ঋণ অপেক্ষা পাওনা বেশি'}
                        </p>
                    </div>
                  </div>
                </div>

                {/* Shop Individual Stats */}
                <div className="space-y-4">
                  <h3 className="text-xl font-black text-slate-800 flex items-center gap-2">
                    <i className="fas fa-store text-indigo-600"></i> দোকান ভিত্তিক লাভ-ক্ষতি
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {dashboardStats.shopSummaries.map((s, idx) => (
                      <div key={idx} className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm hover:shadow-xl transition-all duration-300 group">
                        <div className="flex justify-between items-start mb-4">
                          <h4 className="font-black text-slate-800 text-lg group-hover:text-indigo-600 transition-colors">{s.name}</h4>
                          <span className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center text-slate-300"><i className="fas fa-shopping-bag text-xs"></i></span>
                        </div>
                        <div className="space-y-3">
                          <div className="flex justify-between text-sm">
                            <span className="text-slate-400 font-bold">জমা (সেল):</span>
                            <span className="text-emerald-600 font-black">৳{s.income.toLocaleString()}</span>
                          </div>
                          <div className="flex justify-between text-sm">
                            <span className="text-slate-400 font-bold">খরচ:</span>
                            <span className="text-rose-500 font-black">৳{s.expense.toLocaleString()}</span>
                          </div>
                          <div className="pt-3 border-t border-slate-50 mt-1 flex justify-between font-black">
                            <span className="text-slate-800">নিট লাভ:</span>
                            <span className={s.balance >= 0 ? 'text-indigo-600' : 'text-rose-500'}>
                              ৳{s.balance.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'input' && (
              <div className="space-y-8 animate-fade-in">
                {/* Entry Modes */}
                <div className="bg-white p-6 rounded-[2.5rem] shadow-xl border border-slate-100 flex flex-wrap justify-center gap-4">
                  <button onClick={() => setEntryMode('manual')} className={`px-8 py-3 rounded-full font-black transition-all ${entryMode === 'manual' ? 'bg-indigo-600 text-white shadow-xl scale-105' : 'bg-slate-100 text-slate-500'}`}>ম্যানুয়াল</button>
                  <button onClick={() => setEntryMode('ai')} className={`px-8 py-3 rounded-full font-black transition-all ${entryMode === 'ai' ? 'bg-indigo-600 text-white shadow-xl scale-105' : 'bg-slate-100 text-slate-500'}`}>এআই (AI)</button>
                </div>

                {/* Quick Hawalat Selection Buttons */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <button onClick={() => selectQuickHawalat('taken')} className="p-6 bg-amber-50 border-2 border-amber-100 rounded-[2rem] flex items-center justify-between group hover:bg-amber-100 transition-all">
                    <div className="text-left">
                      <h4 className="text-lg font-black text-amber-800">টাকা হাওয়ালাত নিলাম</h4>
                      <p className="text-xs font-bold text-amber-600 opacity-70">টাকা ধার নিলাম / লোন নিলাম</p>
                    </div>
                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-amber-600 shadow-sm group-hover:scale-110 transition-transform"><i className="fas fa-hand-holding-usd text-xl"></i></div>
                  </button>
                  <button onClick={() => selectQuickHawalat('given')} className="p-6 bg-rose-50 border-2 border-rose-100 rounded-[2rem] flex items-center justify-between group hover:bg-rose-100 transition-all">
                    <div className="text-left">
                      <h4 className="text-lg font-black text-rose-800">টাকা হাওয়ালাত দিলাম</h4>
                      <p className="text-xs font-bold text-rose-600 opacity-70">কাউকে ধার দিলাম / লোন ফেরত দিলাম</p>
                    </div>
                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-rose-600 shadow-sm group-hover:scale-110 transition-transform"><i className="fas fa-handshake text-xl"></i></div>
                  </button>
                </div>
                
                {entryMode === 'manual' ? (
                  <div className="bg-white p-8 rounded-[2.5rem] shadow-2xl border border-slate-100">
                    <form onSubmit={handleManualSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-1"><label className="text-[10px] font-black text-slate-400 ml-1">তারিখ</label><input type="date" value={manualEntry.date} onChange={e => setManualEntry({...manualEntry, date: e.target.value})} className="w-full p-4 border rounded-2xl bg-slate-50" /></div>
                      <div className="space-y-1"><label className="text-[10px] font-black text-slate-400 ml-1">দোকান / অ্যাকাউন্ট</label><select value={manualEntry.shop_name} onChange={e => setManualEntry({...manualEntry, shop_name: e.target.value})} className="w-full p-4 border rounded-2xl font-bold bg-slate-50">{shops.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}</select></div>
                      <div className="space-y-1"><label className="text-[10px] font-black text-slate-400 ml-1">ক্যাটাগরি</label><select value={manualEntry.categoryId} onChange={e => setManualEntry({...manualEntry, categoryId: e.target.value})} className="w-full p-4 border rounded-2xl font-bold bg-slate-50"><option value="">বাছাই করুন</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
                      <div className="space-y-1"><label className="text-[10px] font-black text-slate-400 ml-1">ভাউচার নম্বর</label><input type="text" placeholder="#000" value={manualEntry.voucher_number} onChange={e => setManualEntry({...manualEntry, voucher_number: e.target.value})} className="w-full p-4 border rounded-2xl bg-slate-50" /></div>
                      <div className="md:col-span-2 space-y-1"><label className="text-[10px] font-black text-slate-400 ml-1">পরিমাণ (৳)</label><input type="number" required placeholder="0.00" value={manualEntry.amount} onChange={e => setManualEntry({...manualEntry, amount: e.target.value})} className="w-full p-6 border rounded-3xl text-5xl font-black text-indigo-600 bg-indigo-50/30 border-indigo-100 outline-none" /></div>
                      <div className="md:col-span-2 space-y-1"><label className="text-[10px] font-black text-slate-400 ml-1">বিবরণ বা নোট (ঐচ্ছিক)</label><textarea placeholder="লেনদেনের বিস্তারিত এখানে লিখুন..." value={manualEntry.description} onChange={e => setManualEntry({...manualEntry, description: e.target.value})} className="w-full p-4 border rounded-2xl bg-slate-50 h-24 outline-none focus:ring-2 ring-indigo-500/10" /></div>
                      <button type="submit" className="md:col-span-2 py-5 bg-indigo-600 text-white rounded-3xl font-black text-xl shadow-2xl hover:bg-indigo-700 active:scale-[0.98] transition-all">রেকর্ড সেভ করুন</button>
                    </form>
                  </div>
                ) : (
                  <div className="bg-white p-8 rounded-[2.5rem] shadow-2xl border border-slate-100 space-y-4">
                    <textarea value={userInput} onChange={e => setUserInput(e.target.value)} placeholder="যেমন: আজ ১০০০ টাকা হাওয়ালাত নিলাম এবং ৫০০ টাকা খরচ হয়েছে..." className="w-full h-48 p-8 border rounded-[3rem] text-lg font-medium outline-none bg-slate-50 focus:ring-4 ring-indigo-500/10 transition-all shadow-inner" />
                    <button onClick={handleAISubmit} disabled={isProcessing} className="w-full bg-indigo-600 text-white py-6 rounded-3xl font-black text-xl flex items-center justify-center gap-3 shadow-2xl hover:bg-indigo-700 disabled:bg-slate-300 active:scale-[0.98] transition-all">
                      {isProcessing ? <i className="fas fa-spinner animate-spin"></i> : <i className="fas fa-magic"></i>}
                      {isProcessing ? 'প্রসেস হচ্ছে...' : 'এআই ম্যাজিক (AI Save)'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'history' && (
              <div className="space-y-6">
                {/* Advanced Filter Section */}
                <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm space-y-6">
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <h3 className="text-xl font-black text-slate-800">লেনদেনের ইতিহাস</h3>
                    <div className="flex flex-wrap gap-2">
                      <div className="flex bg-slate-100 p-1 rounded-xl">
                        <button onClick={() => setHistShowAllTime(true)} className={`px-4 py-2 rounded-lg text-xs font-black transition-all ${histShowAllTime ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500'}`}>সব সময়</button>
                        <button onClick={() => setHistShowAllTime(false)} className={`px-4 py-2 rounded-lg text-xs font-black transition-all ${!histShowAllTime ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500'}`}>ফিল্টার</button>
                      </div>
                      <button 
                        onClick={handlePrintStatement}
                        className="flex items-center gap-2 px-4 py-2 bg-indigo-50 text-indigo-600 rounded-xl text-xs font-black border border-indigo-100 hover:bg-indigo-100 transition-all"
                      >
                        <i className="fas fa-print"></i> স্টেটমেন্ট প্রিন্ট
                      </button>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-slate-400 uppercase ml-1">দোকান</label>
                      <select value={histFilterShop} onChange={e => setHistFilterShop(e.target.value)} className="w-full p-3 border rounded-xl text-sm font-bold bg-slate-50 outline-none">
                        <option value="All">সব দোকান</option>
                        {shops.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-slate-400 uppercase ml-1">ক্যাটাগরি</label>
                      <select value={histFilterCategory} onChange={e => setHistFilterCategory(e.target.value)} className="w-full p-3 border rounded-xl text-sm font-bold bg-slate-50 outline-none">
                        <option value="All">সব ক্যাটাগরি</option>
                        {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                      </select>
                    </div>
                    {!histShowAllTime && (
                      <>
                        <div className="space-y-1">
                          <label className="text-[10px] font-black text-slate-400 uppercase ml-1">শুরু:</label>
                          <input type="date" value={histStartDate} onChange={e => setHistStartDate(e.target.value)} className="w-full p-3 border rounded-xl text-xs font-bold bg-slate-50" />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-black text-slate-400 uppercase ml-1">শেষ:</label>
                          <input type="date" value={histEndDate} onChange={e => setHistEndDate(e.target.value)} className="w-full p-3 border rounded-xl text-xs font-bold bg-slate-50" />
                        </div>
                      </>
                    )}
                  </div>

                  {/* Filter Summary Results */}
                  <div className="pt-6 border-t border-slate-50 grid grid-cols-1 md:grid-cols-3 gap-4">
                     <div className="bg-emerald-50 p-4 rounded-2xl flex items-center gap-4 border border-emerald-100 shadow-sm">
                        <div className="w-10 h-10 rounded-full bg-emerald-500 text-white flex items-center justify-center text-lg"><i className="fas fa-plus"></i></div>
                        <div>
                           <p className="text-[10px] font-black text-emerald-600 uppercase">মোট জমা (+)</p>
                           <p className="text-xl font-black text-emerald-700">৳{historyStats.totalInc.toLocaleString()}</p>
                        </div>
                     </div>
                     <div className="bg-rose-50 p-4 rounded-2xl flex items-center gap-4 border border-rose-100 shadow-sm">
                        <div className="w-10 h-10 rounded-full bg-rose-500 text-white flex items-center justify-center text-lg"><i className="fas fa-minus"></i></div>
                        <div>
                           <p className="text-[10px] font-black text-rose-600 uppercase">মোট খরচ (-)</p>
                           <p className="text-xl font-black text-rose-700">৳{historyStats.totalExp.toLocaleString()}</p>
                        </div>
                     </div>
                     <div className="bg-slate-900 p-4 rounded-2xl flex items-center gap-4 text-white shadow-xl shadow-slate-200">
                        <div className="w-10 h-10 rounded-full bg-indigo-600 text-white flex items-center justify-center text-lg"><i className="fas fa-wallet"></i></div>
                        <div>
                           <p className="text-[10px] font-black text-slate-400 uppercase">নিট ব্যালেন্স</p>
                           <p className="text-xl font-black">৳{historyStats.balance.toLocaleString()}</p>
                        </div>
                     </div>
                  </div>
                </div>
                
                <TransactionTable 
                  transactions={historyStats.filtered} 
                  onDelete={id => initiateAction(id, 'delete', 'transaction')} 
                  onEdit={t => initiateAction(t.id, 'edit', 'transaction', t)} 
                  onPrint={handlePrint}
                />
              </div>
            )}

            {activeTab === 'settings' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pb-20">
                {/* Admin Password Management */}
                <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-xl md:col-span-2 group">
                  <h3 className="font-black text-xl mb-6 flex items-center gap-2 group-hover:text-indigo-600 transition-colors">
                    <i className="fas fa-shield-alt"></i> অ্যাডমিন পাসওয়ার্ড পরিবর্তন
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-slate-400 uppercase ml-1">বর্তমান পাসওয়ার্ড</label>
                      <input type="password" value={currentPassInput} onChange={e => setCurrentPassInput(e.target.value)} placeholder="••••" className="w-full p-4 border rounded-2xl font-bold bg-slate-50" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-black text-slate-400 uppercase ml-1">নতুন পাসওয়ার্ড</label>
                      <input type="password" value={newPassInput} onChange={e => setNewPassInput(e.target.value)} placeholder="••••" className="w-full p-4 border rounded-2xl font-bold bg-slate-50" />
                    </div>
                    <div className="sm:col-span-2 flex flex-col sm:flex-row gap-4 pt-2">
                      <button onClick={handleUpdateAdminPassword} className="flex-1 bg-indigo-600 text-white py-4 rounded-2xl font-black shadow-xl hover:bg-indigo-700 transition-all">পাসওয়ার্ড আপডেট</button>
                      <button onClick={handleForgotAdminPassword} className="flex-1 bg-slate-100 text-slate-600 py-4 rounded-2xl font-black hover:bg-slate-200 transition-all">পাসওয়ার্ড রিসেট (1234)</button>
                    </div>
                  </div>
                </div>

                {/* Shop Management Section */}
                <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-lg">
                  <h3 className="font-black text-lg mb-6 flex items-center gap-2 text-slate-800"><i className="fas fa-store text-indigo-500"></i> দোকান ও অ্যাকাউন্ট</h3>
                  <div className="flex gap-2 mb-6">
                    <input type="text" value={newShopName} onChange={e => setNewShopName(e.target.value)} placeholder="নতুন দোকানের নাম..." className="flex-1 p-4 border rounded-2xl font-bold bg-slate-50" />
                    <button onClick={async () => {
                      if (!newShopName.trim()) return;
                      await supabase.from('shops').insert([{ name: newShopName, user_id: session.user.id }]);
                      setNewShopName('');
                      fetchData();
                    }} className="bg-indigo-600 text-white px-8 py-4 rounded-2xl font-black shadow-lg">যোগ</button>
                  </div>
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-2">
                    {shops.map(s => (
                      <div key={s.id} className="p-4 bg-slate-50 rounded-2xl flex justify-between items-center text-sm font-bold border border-slate-100 group">
                        <span>{s.name}</span>
                        {s.name !== MAIN_CASH_ACCOUNT && <button onClick={() => initiateAction(s.id, 'delete', 'shop')} className="text-slate-300 group-hover:text-rose-500 transition-colors"><i className="fas fa-times-circle"></i></button>}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Category Management Section */}
                <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-lg">
                  <h3 className="font-black text-lg mb-6 flex items-center gap-2 text-slate-800"><i className="fas fa-tags text-indigo-500"></i> লেনদেনের ক্যাটাগরি</h3>
                  <div className="flex flex-col gap-3 mb-6">
                    <input type="text" value={newCategoryName} onChange={e => setNewCategoryName(e.target.value)} placeholder="নতুন ক্যাটাগরি..." className="p-4 border rounded-2xl font-bold bg-slate-50" />
                    <div className="flex gap-2">
                      <select value={newCategoryType} onChange={e => setNewCategoryType(e.target.value as TransactionType)} className="flex-1 p-4 border rounded-2xl font-bold bg-slate-50">
                        <option value={TransactionType.INCOME}>জমা (Income)</option>
                        <option value={TransactionType.EXPENSE}>খরচ (Expense)</option>
                      </select>
                      <button onClick={async () => {
                        if (!newCategoryName.trim()) return;
                        await supabase.from('categories').insert([{ name: newCategoryName, type: newCategoryType, user_id: session.user.id }]);
                        setNewCategoryName('');
                        fetchData();
                      }} className="bg-indigo-600 text-white px-8 py-4 rounded-2xl font-black shadow-lg">যোগ</button>
                    </div>
                  </div>
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-2">
                    {categories.map(c => (
                      <div key={c.id} className="p-4 bg-slate-50 rounded-2xl flex justify-between items-center text-sm font-bold border border-slate-100 group">
                        <span className="flex items-center gap-2">{c.name} <span className={`text-[8px] uppercase px-2 py-0.5 rounded-full ${c.type === TransactionType.INCOME ? 'bg-emerald-100 text-emerald-600' : 'bg-rose-100 text-rose-600'}`}>{c.type === TransactionType.INCOME ? 'জমা' : 'খরচ'}</span></span>
                        <button onClick={() => initiateAction(c.id, 'delete', 'category')} className="text-slate-300 group-hover:text-rose-500 transition-colors"><i className="fas fa-times-circle"></i></button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Danger Zone (Reset All Data) */}
                <div className="bg-rose-50 p-8 rounded-[2.5rem] border-2 border-dashed border-rose-200 md:col-span-2 mt-4">
                  <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                    <div className="text-center md:text-left">
                      <h3 className="font-black text-rose-800 text-xl flex items-center justify-center md:justify-start gap-2">
                        <i className="fas fa-exclamation-triangle"></i> বিপদজনক এলাকা (Danger Zone)
                      </h3>
                      <p className="text-sm text-rose-600 font-bold mt-1">সব লেনদেনের ডাটা স্থায়ীভাবে মুছে ফেলার জন্য নিচের বাটনটি ব্যবহার করুন।</p>
                    </div>
                    <button 
                      onClick={() => initiateAction('', 'reset_all', 'all')}
                      className="px-8 py-4 bg-rose-600 text-white rounded-2xl font-black shadow-lg shadow-rose-200 hover:bg-rose-700 active:scale-95 transition-all flex items-center gap-2"
                    >
                      <i className="fas fa-trash-restore"></i> সব ডাটা রিসেট করুন
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Edit Modal (Popup) */}
      {editModalOpen && editFormData && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[600] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-[3rem] shadow-2xl overflow-hidden animate-fade-in border border-white/20">
            <div className="p-8 bg-indigo-600 text-white flex justify-between items-center">
              <h3 className="text-2xl font-black">রেকর্ড আপডেট করুন</h3>
              <button onClick={() => setEditModalOpen(false)}><i className="fas fa-times"></i></button>
            </div>
            <form onSubmit={handleEditSubmit} className="p-8 grid grid-cols-2 gap-6">
              <div className="space-y-1 col-span-2 md:col-span-1"><label className="text-[10px] font-black text-slate-400 uppercase ml-1">তারিখ</label><input type="date" value={editFormData.date} onChange={e => setEditFormData({...editFormData, date: e.target.value})} className="w-full p-4 border rounded-2xl bg-slate-50" /></div>
              <div className="space-y-1 col-span-2 md:col-span-1"><label className="text-[10px] font-black text-slate-400 uppercase ml-1">দোকান</label><select value={editFormData.shop_name} onChange={e => setEditFormData({...editFormData, shop_name: e.target.value})} className="w-full p-4 border rounded-2xl font-bold bg-slate-50">{shops.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}</select></div>
              <div className="space-y-1 col-span-2"><label className="text-[10px] font-black text-slate-400 uppercase ml-1">পরিমাণ (৳)</label><input type="number" value={editFormData.amount} onChange={e => setEditFormData({...editFormData, amount: e.target.value})} className="w-full p-5 border rounded-3xl text-3xl font-black bg-indigo-50/30 text-indigo-600 outline-none" /></div>
              <div className="space-y-1 col-span-2"><label className="text-[10px] font-black text-slate-400 uppercase ml-1">বিবরণ</label><input type="text" value={editFormData.description} onChange={e => setEditFormData({...editFormData, description: e.target.value})} className="w-full p-4 border rounded-2xl bg-slate-50" /></div>
              <button type="submit" className="col-span-2 py-5 bg-indigo-600 text-white rounded-3xl font-black text-xl shadow-2xl hover:bg-indigo-700 transition-all">আপডেট নিশ্চিত করুন</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
