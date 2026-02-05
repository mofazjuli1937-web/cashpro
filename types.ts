
export enum TransactionType {
  INCOME = 'INCOME',
  EXPENSE = 'EXPENSE'
}

export interface Transaction {
  id: string;
  date: string;
  shop_name: string;
  category: string;
  voucher_number: string;
  type: TransactionType;
  amount: number;
  description: string;
}

export interface Shop {
  id: string;
  name: string;
}

export interface TransactionCategory {
  id: string;
  name: string;
  type: TransactionType;
}

export interface DashboardStats {
  totalIncome: number;
  totalExpense: number;
  netProfit: number;
  transactionsByDate: { date: string; income: number; expense: number }[];
  transactionsByShop: { name: string; income: number; expense: number }[];
}
