
import React from 'react';
import { Transaction, TransactionType } from '../types';

interface TransactionTableProps {
  transactions: Transaction[];
  onDelete?: (id: string) => void;
  onEdit?: (transaction: Transaction) => void;
  onPrint?: (transaction: Transaction) => void;
}

const TransactionTable: React.FC<TransactionTableProps> = ({ transactions, onDelete, onEdit, onPrint }) => {
  if (transactions.length === 0) {
    return (
      <div className="text-center py-20 bg-white rounded-3xl border-2 border-dashed border-slate-200">
        <div className="text-slate-300 text-5xl mb-4"><i className="fas fa-folder-open"></i></div>
        <p className="text-slate-400 font-bold italic">কোন লেনদেনের তথ্য পাওয়া যায়নি।</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto bg-white rounded-3xl shadow-xl border border-slate-200">
      <table className="min-w-full divide-y divide-slate-100">
        <thead className="bg-slate-50/50">
          <tr>
            <th className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">তারিখ</th>
            <th className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">দোকান</th>
            <th className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">ক্যাটাগরি ও বিবরণ</th>
            <th className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">ভাউচার</th>
            <th className="px-6 py-4 text-right text-[10px] font-black text-slate-400 uppercase tracking-widest">পরিমাণ</th>
            <th className="px-6 py-4 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest">অ্যাকশন</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {transactions.map((t) => (
            <tr key={t.id} className="hover:bg-slate-50 transition-colors group">
              <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500 font-medium">{t.date}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm font-black text-slate-800">{t.shop_name}</td>
              <td className="px-6 py-4">
                <div className="flex flex-col">
                  <span className={`w-fit px-3 py-1 text-[10px] font-black rounded-full uppercase mb-1 ${
                    t.type === TransactionType.INCOME ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                  }`}>
                    {t.category}
                  </span>
                  {t.description && (
                    <span className="text-[11px] text-slate-400 font-medium italic line-clamp-1" title={t.description}>
                      {t.description}
                    </span>
                  )}
                </div>
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-400">#{t.voucher_number}</td>
              <td className="px-6 py-4 whitespace-nowrap text-right font-black text-slate-900">
                <span className={t.type === TransactionType.INCOME ? 'text-emerald-600' : 'text-rose-600'}>
                  {t.type === TransactionType.INCOME ? '+' : '-'} ৳{t.amount.toLocaleString()}
                </span>
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-center">
                <div className="flex items-center justify-center gap-1">
                  {onPrint && (
                    <button 
                      onClick={() => onPrint(t)}
                      className="p-2 text-slate-300 hover:text-blue-600 transition-colors"
                      title="প্রিন্ট ইনভয়েস"
                    >
                      <i className="fas fa-print"></i>
                    </button>
                  )}
                  {onEdit && (
                    <button 
                      onClick={() => onEdit(t)}
                      className="p-2 text-slate-300 hover:text-indigo-600 transition-colors"
                      title="এডিট"
                    >
                      <i className="fas fa-pencil-alt"></i>
                    </button>
                  )}
                  {onDelete && (
                    <button 
                      onClick={() => onDelete(t.id)}
                      className="p-2 text-slate-300 hover:text-rose-500 transition-colors"
                      title="ডিলিট"
                    >
                      <i className="fas fa-trash-alt"></i>
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default TransactionTable;
