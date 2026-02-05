
import React, { useState } from 'react';
import { supabase } from '../lib/supabase';

const Auth: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [showOtpInput, setShowOtpInput] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      if (isForgotPassword) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin,
        });
        if (error) throw error;
        setSuccess('আপনার ইমেইলে পাসওয়ার্ড রিসেট লিঙ্ক পাঠানো হয়েছে। ইমেইলটি চেক করুন।');
      } else if (isRegistering) {
        const { data, error } = await supabase.auth.signUp({ 
          email, 
          password,
        });
        if (error) throw error;
        if (data.user) {
          setSuccess('আপনার ইমেইলে একটি ভেরিফিকেশন কোড পাঠানো হয়েছে। সেটি নিচে লিখুন।');
          setShowOtpInput(true);
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          if (error.message.includes('Email not confirmed')) {
            setError('আপনার ইমেইলটি ভেরিফাই করা হয়নি। নতুন কোড পেতে আবার চেষ্টা করুন।');
            setShowOtpInput(true);
            return;
          }
          throw error;
        }
      }
    } catch (err: any) {
      setError(err.message || 'একটি সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const { error } = await supabase.auth.verifyOtp({
        email,
        token: otpCode,
        type: 'signup'
      });
      if (error) throw error;
      setSuccess('ইমেইল সফলভাবে ভেরিফাই হয়েছে! এখন লগইন করতে পারেন।');
      setShowOtpInput(false);
      setIsRegistering(false);
    } catch (err: any) {
      setError(err.message || 'ভেরিফিকেশন কোডটি সঠিক নয়।');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-900 p-4">
      <div className="bg-white w-full max-w-md p-8 rounded-[2.5rem] shadow-2xl animate-fade-in border border-slate-100">
        <div className="text-center mb-10">
          <div className="bg-indigo-600 w-16 h-16 rounded-2xl flex items-center justify-center text-white text-3xl mx-auto mb-4 shadow-xl shadow-indigo-200">
            <i className="fas fa-wallet"></i>
          </div>
          <h1 className="text-3xl font-black text-slate-800 tracking-tight">CASH PRO</h1>
          <p className="text-slate-400 font-bold mt-2">স্মার্ট বিজনেস ক্যাশ ম্যানেজার</p>
        </div>

        {error && (
          <div className="bg-rose-50 text-rose-600 p-4 rounded-xl text-sm font-bold mb-6 border border-rose-100 flex items-start gap-3">
            <i className="fas fa-exclamation-circle mt-0.5"></i>
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="bg-emerald-50 text-emerald-600 p-4 rounded-xl text-sm font-bold mb-6 border border-emerald-100 flex items-start gap-3">
            <i className="fas fa-check-circle mt-0.5"></i>
            <span>{success}</span>
          </div>
        )}

        {!showOtpInput ? (
          <form onSubmit={handleAuth} className="space-y-4">
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block ml-1">ইমেইল ঠিকানা</label>
              <input 
                type="email" 
                required 
                value={email} 
                onChange={(e) => setEmail(e.target.value)} 
                className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 ring-indigo-500/20 font-bold transition-all focus:border-indigo-300"
                placeholder="আপনার ইমেইল"
              />
            </div>
            {!isForgotPassword && (
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block ml-1">পাসওয়ার্ড</label>
                <input 
                  type="password" 
                  required 
                  value={password} 
                  onChange={(e) => setPassword(e.target.value)} 
                  className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 ring-indigo-500/20 font-bold transition-all focus:border-indigo-300"
                  placeholder="••••••••"
                />
              </div>
            )}
            
            <button 
              type="submit" 
              disabled={loading}
              className="w-full py-4 bg-indigo-600 text-white rounded-xl font-black text-lg hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-100 flex items-center justify-center gap-2 active:scale-[0.98] disabled:bg-slate-300"
            >
              {loading ? <i className="fas fa-circle-notch animate-spin"></i> : <i className={isForgotPassword ? "fas fa-paper-plane" : (isRegistering ? "fas fa-user-plus" : "fas fa-sign-in-alt")}></i>}
              {isForgotPassword ? 'রিসেট লিঙ্ক পাঠান' : (isRegistering ? 'একাউন্ট তৈরি করুন' : 'লগইন করুন')}
            </button>

            {!isRegistering && (
              <div className="text-center pt-2">
                <button 
                  type="button"
                  onClick={() => setIsForgotPassword(!isForgotPassword)}
                  className="text-xs font-bold text-slate-400 hover:text-indigo-600 transition-colors"
                >
                  {isForgotPassword ? 'লগইন করতে ফিরে যান' : 'পাসওয়ার্ড ভুলে গেছেন? রিসেট করুন'}
                </button>
              </div>
            )}
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-6">
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3 block text-center">ইমেইলে পাঠানো ৬ ডিজিটের কোড দিন</label>
              <input 
                type="text" 
                required 
                maxLength={6}
                value={otpCode} 
                onChange={(e) => setOtpCode(e.target.value)} 
                className="w-full p-5 bg-slate-50 border-2 border-indigo-100 rounded-2xl outline-none focus:border-indigo-500 font-black text-3xl tracking-[0.5em] text-center text-indigo-600"
                placeholder="000000"
              />
            </div>
            <button 
              type="submit" 
              disabled={loading || otpCode.length < 6}
              className="w-full py-4 bg-indigo-600 text-white rounded-xl font-black text-lg hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-100 flex items-center justify-center gap-2 disabled:bg-slate-300"
            >
              {loading ? <i className="fas fa-circle-notch animate-spin"></i> : <i className="fas fa-shield-check"></i>}
              কোড ভেরিফাই করুন
            </button>
          </form>
        )}

        {!showOtpInput && (
          <div className="mt-8 pt-8 border-t border-slate-100 text-center">
            <button 
              onClick={() => {
                setIsRegistering(!isRegistering);
                setIsForgotPassword(false);
                setError(null);
                setSuccess(null);
              }}
              className="text-indigo-600 font-black hover:text-indigo-800 transition-colors text-sm"
            >
              {isRegistering ? 'আগে থেকেই একাউন্ট আছে? লগইন' : 'নতুন একাউন্ট প্রয়োজন? রেজিস্ট্রেশন'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default Auth;
