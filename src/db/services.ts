import { Expense, Balance, getDB, ExpenseDB } from './config';
import { startOfMonth, endOfMonth, addMonths } from 'date-fns';

// Funciones para exportar e importar la base de datos
export async function exportDatabase() {
  const db = await getDB();
  const data: Record<string, any[]> = {};

  // Exportar datos de cada store
  if (db.objectStoreNames.contains('expenses')) {
    data.expenses = await db.getAll('expenses');
  }
  
  if (db.objectStoreNames.contains('balance')) {
    data.balance = await db.getAll('balance');
  }
  
  if (db.objectStoreNames.contains('savings')) {
    data.savings = await db.getAll('savings');
  }


  if (db.objectStoreNames.contains('accounts')) {
    data.accounts = await db.getAll('accounts');
  }

  if (db.objectStoreNames.contains('savingsMovements')) {
    data.savingsMovements = await db.getAll('savingsMovements');
  }

  if (db.objectStoreNames.contains('monthPlans')) {
    data.monthPlans = await db.getAll('monthPlans');
  }

  if (db.objectStoreNames.contains('budgets')) {
    data.budgets = await db.getAll('budgets');
  }

  if (db.objectStoreNames.contains('movements')) {
    data.movements = await db.getAll('movements');
  }

  if (db.objectStoreNames.contains('categories')) {
    data.categories = await db.getAll('categories');
  }

  return data;
}

export async function importDatabase(data: Record<string, any[]>) {
  const db = await getDB();
  
  // Importar datos a cada store
  if (data.expenses && db.objectStoreNames.contains('expenses')) {
    const tx = db.transaction('expenses', 'readwrite');
    const store = tx.objectStore('expenses');
    
    // Limpiar store actual
    await store.clear();
    
    // Importar datos
    for (const expense of data.expenses) {
      // Normalizar campos de fecha para asegurar que sean objetos Date
      const normalized = {
        ...expense,
        date: expense?.date instanceof Date ? expense.date : new Date(expense?.date),
        nextPaymentDate: expense?.nextPaymentDate
          ? (expense.nextPaymentDate instanceof Date ? expense.nextPaymentDate : new Date(expense.nextPaymentDate))
          : undefined,
        paymentHistory: Array.isArray(expense?.paymentHistory)
          ? expense.paymentHistory.map((record: any) => ({
              ...record,
              date: record?.date instanceof Date ? record.date : new Date(record?.date)
            }))
          : expense?.paymentHistory
      };
      await store.add(normalized);
    }
    
    await tx.done;
  }
  
  if (data.balance && db.objectStoreNames.contains('balance')) {
    const tx = db.transaction('balance', 'readwrite');
    const store = tx.objectStore('balance');
    
    await store.clear();
    
    for (const balance of data.balance) {
      const normalized = {
        ...balance,
        date: balance?.date instanceof Date ? balance.date : new Date(balance?.date)
      };
      await store.add(normalized);
    }
    
    await tx.done;
  }
  
  if (data.savings && db.objectStoreNames.contains('savings')) {
    const tx = db.transaction('savings', 'readwrite');
    const store = tx.objectStore('savings');
    
    await store.clear();
    
    for (const goal of data.savings) {
      const normalized = {
        ...goal,
        startDate: goal?.startDate instanceof Date ? goal.startDate : new Date(goal?.startDate),
        targetDate: goal?.targetDate ? (goal.targetDate instanceof Date ? goal.targetDate : new Date(goal.targetDate)) : undefined,
        completed: Boolean(goal?.completed)
      };
      await store.add(normalized);
    }
    
    await tx.done;
  }

  
  if (data.accounts && db.objectStoreNames.contains('accounts')) {
    const tx = db.transaction('accounts', 'readwrite');
    const store = tx.objectStore('accounts');

    await store.clear();

    for (const account of data.accounts) {
      const normalized = {
        ...account,
        createdAt: account?.createdAt instanceof Date ? account.createdAt : new Date(account?.createdAt)
      };
      await store.add(normalized);
    }

    await tx.done;
  }

  if (data.savingsMovements && db.objectStoreNames.contains('savingsMovements')) {
    const tx = db.transaction('savingsMovements', 'readwrite');
    const store = tx.objectStore('savingsMovements');

    await store.clear();

    for (const movement of data.savingsMovements) {
      const normalized = {
        ...movement,
        date: movement?.date instanceof Date ? movement.date : new Date(movement?.date),
        affectsBalance: Boolean(movement?.affectsBalance)
      };
      await store.add(normalized);
    }

    await tx.done;
  }

  if (data.monthPlans && db.objectStoreNames.contains('monthPlans')) {
    const tx = db.transaction('monthPlans', 'readwrite');
    const store = tx.objectStore('monthPlans');

    await store.clear();

    for (const plan of data.monthPlans) {
      await store.add({
        ...plan,
        distribution: Array.isArray(plan?.distribution) ? plan.distribution : [],
        updatedAt: plan?.updatedAt instanceof Date ? plan.updatedAt : new Date(plan?.updatedAt ?? Date.now()),
        appliedAt: plan?.appliedAt ? new Date(plan.appliedAt) : undefined,
      });
    }

    await tx.done;
  }

  // Copias antiguas no traen presupuestos: solo se reemplazan si vienen en los datos
  if (data.budgets && db.objectStoreNames.contains('budgets')) {
    const tx = db.transaction('budgets', 'readwrite');
    const store = tx.objectStore('budgets');

    await store.clear();

    for (const budget of data.budgets) {
      await store.add({
        ...budget,
        monthlyBudget: Number(budget?.monthlyBudget) || 0,
        updatedAt: budget?.updatedAt instanceof Date ? budget.updatedAt : new Date(budget?.updatedAt ?? Date.now()),
      });
    }

    await tx.done;
  }

  // Ingresos y traspasos: solo se reemplazan si vienen en los datos (copias antiguas no los traen)
  if (data.movements && db.objectStoreNames.contains('movements')) {
    const tx = db.transaction('movements', 'readwrite');
    const store = tx.objectStore('movements');
    await store.clear();
    for (const m of data.movements) {
      await store.add({
        ...m,
        amount: Number(m?.amount) || 0,
        date: m?.date instanceof Date ? m.date : new Date(m?.date),
        createdAt: m?.createdAt instanceof Date ? m.createdAt : new Date(m?.createdAt ?? Date.now()),
      });
    }
    await tx.done;
  }

  if (data.categories && db.objectStoreNames.contains('categories')) {
    const tx = db.transaction('categories', 'readwrite');
    const store = tx.objectStore('categories');
    await store.clear();
    for (const c of data.categories) {
      await store.add({ ...c, createdAt: c?.createdAt instanceof Date ? c.createdAt : new Date(c?.createdAt ?? Date.now()) });
    }
    await tx.done;
  }

  return true;
}

export async function clearStore(storeName: keyof ExpenseDB) {
  const db = await getDB();
  
  if (db.objectStoreNames.contains(storeName)) {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    
    await store.clear();
    await tx.done;
    
    return true;
  }
  
  return false;
}

// Expense Services
export async function addExpense(expense: Omit<Expense, 'id'>) {
  const db = await getDB();
  return db.add('expenses', expense);
}

export async function updateExpense(expense: Expense) {
  const db = await getDB();
  return db.put('expenses', expense);
}

export async function deleteExpense(id: number) {
  const db = await getDB();
  return db.delete('expenses', id);
}

export async function getExpensesByMonth(date: Date) {
  const db = await getDB();
  const start = startOfMonth(date);
  const end = endOfMonth(date);
  const targetMonth = date.getMonth();
  const targetYear = date.getFullYear();

  const expenses = await db.getAllFromIndex('expenses', 'date');
  const result: Expense[] = [];

  for (const expense of expenses) {
    const expenseDate = new Date(expense.date);
    if (expense.frequency === 'one-time') {
      if (expenseDate >= start && expenseDate <= end) {
        result.push(expense);
      }
      continue;
    }

    // For recurring expenses, check if they should appear in this month and are within duration
    const monthDiff = (targetYear - expenseDate.getFullYear()) * 12 + (targetMonth - expenseDate.getMonth());

    // If duration is set, check if we're still within the payment period
    if (expense.duration && monthDiff >= expense.duration) {
      continue;
    }

    let shouldInclude = false;
    switch (expense.frequency) {
      case 'monthly':
        shouldInclude = monthDiff >= 0;
        break;
      case 'bi-monthly':
        shouldInclude = monthDiff >= 0 && monthDiff % 2 === 0;
        break;
      case 'quarterly':
        shouldInclude = monthDiff >= 0 && monthDiff % 3 === 0;
        break;
      case 'annual':
        shouldInclude = monthDiff >= 0 && monthDiff % 12 === 0;
        break;
      default:
        shouldInclude = false;
    }

    if (shouldInclude) {
      // For recurring expenses, create a copy with isPaid status and amount for this specific month
      const recurringExpense: Expense = { ...expense };

      // Check payment history for this specific month
      const paymentRecord = expense.paymentHistory?.find((record: any) => {
        const recordDate = new Date(record.date);
        return recordDate.getMonth() === targetMonth && recordDate.getFullYear() === targetYear;
      });

      // Set isPaid and amount based on the payment history for this specific month
      recurringExpense.isPaid = Boolean(paymentRecord?.isPaid);
      if (paymentRecord && typeof paymentRecord.amount === 'number') {
        recurringExpense.amount = paymentRecord.amount;
      } else {
        recurringExpense.amount = expense.amount;
      }

      result.push(recurringExpense);
    }
  }

  return result;
}

export async function getAllExpenses() {
  const db = await getDB();
  return db.getAll('expenses');
}

// Balance Services
export async function updateBalance(balance: Omit<Balance, 'id'>) {
  const db = await getDB();
  const currentBalance = await db.getAll('balance');
  
  if (currentBalance.length > 0) {
    return db.put('balance', { ...balance, id: currentBalance[0].id });
  } else {
    return db.add('balance', balance);
  }
}

export async function getCurrentBalance() {
  const db = await getDB();
  const balances = await db.getAll('balance');
  return balances[0] || null;
}

// Utility functions
export async function calculateMonthlyBalance(date: Date) {
  const expenses = await getExpensesByMonth(date);
  const currentBalance = await getCurrentBalance();
  
  if (!currentBalance) return null;

  const totalExpenses = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const remainingBalance = currentBalance.amount + currentBalance.monthlyIncome - totalExpenses;
  
  return {
    totalExpenses,
    remainingBalance,
    monthlyIncome: currentBalance.monthlyIncome,
    currentBalance: currentBalance.amount
  };
}

export async function getUpcomingExpenses(months: number = 3) {
  const db = await getDB();
  const now = new Date();
  const futureDate = addMonths(now, months);
  
  const expenses = await db.getAllFromIndex('expenses', 'date');
  return expenses.filter(expense => {
    const nextPaymentDate = new Date(expense.nextPaymentDate || expense.date);
    return nextPaymentDate <= futureDate;
  });
}