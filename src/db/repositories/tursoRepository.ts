import { Client } from '@libsql/client';
import { 
  DatabaseRepository, 
  ExpenseRepository, 
  BalanceRepository, 
  SavingsRepository, 
  BudgetRepository,
  MovementRepository,
  CategoryRepository,
  AccountRepository,
  SavingsMovementRepository,
  MonthPlanRepository,
  DatabaseOperations 
} from './interfaces';
import { 
  Expense, 
  Balance, 
  SavingsGoal, 
  CategoryBudget,
  AccountMovement,
  CustomCategory,
  PaymentRecord,
  Account,
  SavingsMovement,
  MonthPlan
} from '../config';
import { 
  dateToString, 
  stringToDate, 
  booleanToNumber, 
  numberToBoolean 
} from '../tursoConfig';
import { startOfMonth, endOfMonth, addMonths } from 'date-fns';

class TursoExpenseRepository implements ExpenseRepository {
  private client: Client;

  constructor(client: Client) {
    this.client = client;
  }

  async create(expense: Omit<Expense, 'id'>): Promise<Expense> {
    const result = await this.client.execute({
      sql: `INSERT INTO expenses (amount, category, description, date, frequency, next_payment_date, is_paid, payment_history, duration, account_id, savings_goal_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      args: [
        expense.amount,
        expense.category,
        expense.description,
        dateToString(expense.date),
        expense.frequency,
        expense.nextPaymentDate ? dateToString(expense.nextPaymentDate) : null,
        booleanToNumber(expense.isPaid),
        expense.paymentHistory ? JSON.stringify(expense.paymentHistory) : null,
        expense.duration || null,
        expense.accountId ?? null,
        expense.savingsGoalId ?? null
      ]
    });

    return this.mapRowToExpense(result.rows[0]);
  }

  async update(expense: Expense): Promise<Expense> {
    await this.client.execute({
      sql: `UPDATE expenses SET amount = ?, category = ?, description = ?, date = ?, frequency = ?,
            next_payment_date = ?, is_paid = ?, payment_history = ?, duration = ?, account_id = ?, savings_goal_id = ?,
            updated_at = CURRENT_TIMESTAMP
            WHERE id = ?`,
      args: [
        expense.amount,
        expense.category,
        expense.description,
        dateToString(expense.date),
        expense.frequency,
        expense.nextPaymentDate ? dateToString(expense.nextPaymentDate) : null,
        booleanToNumber(expense.isPaid),
        expense.paymentHistory ? JSON.stringify(expense.paymentHistory) : null,
        expense.duration || null,
        expense.accountId ?? null,
        expense.savingsGoalId ?? null,
        expense.id!
      ]
    });

    return expense;
  }

  async delete(id: number): Promise<boolean> {
    try {
      await this.client.execute({
        sql: 'DELETE FROM expenses WHERE id = ?',
        args: [id]
      });
      return true;
    } catch {
      return false;
    }
  }

  async findById(id: number): Promise<Expense | undefined> {
    const result = await this.client.execute({
      sql: 'SELECT * FROM expenses WHERE id = ?',
      args: [id]
    });

    return result.rows[0] ? this.mapRowToExpense(result.rows[0]) : undefined;
  }

  async findAll(): Promise<Expense[]> {
    const result = await this.client.execute('SELECT * FROM expenses ORDER BY date DESC');
    return result.rows.map(row => this.mapRowToExpense(row));
  }

  async findByMonth(date: Date): Promise<Expense[]> {
    // Replicar la lógica de IndexedDB para soportar gastos recurrentes
    const start = startOfMonth(date);
    const end = endOfMonth(date);
    const targetMonth = date.getMonth();
    const targetYear = date.getFullYear();

    // Obtener todos los gastos y filtrar/derivar según frecuencia
    const allResult = await this.client.execute('SELECT * FROM expenses ORDER BY date DESC');
    const allExpenses = allResult.rows.map(row => this.mapRowToExpense(row));

    const monthExpenses: Expense[] = [];

    for (const expense of allExpenses) {
      const expenseDate = new Date(expense.date);

      if (expense.frequency === 'one-time') {
        if (expenseDate >= start && expenseDate <= end) {
          monthExpenses.push(expense);
        }
        continue;
      }

      // Para gastos recurrentes, verificar si deben aparecer en este mes y si están dentro de la duración
      const monthDiff = (targetYear - expenseDate.getFullYear()) * 12 + (targetMonth - expenseDate.getMonth());

      // Si hay duración, comprobar que seguimos dentro del periodo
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
        const recurringExpense = { ...expense };

        // Ajustar isPaid y amount según paymentHistory para este mes específico
        const paymentRecord = expense.paymentHistory?.find((record: any) => {
          const recordDate = new Date(record.date);
          return recordDate.getMonth() === targetMonth && recordDate.getFullYear() === targetYear;
        });

        recurringExpense.isPaid = paymentRecord?.isPaid || false;
        recurringExpense.amount = paymentRecord?.amount || expense.amount;

        monthExpenses.push(recurringExpense);
      }
    }

    return monthExpenses;
  }

  async findByCategory(category: string): Promise<Expense[]> {
    const result = await this.client.execute({
      sql: 'SELECT * FROM expenses WHERE category = ? ORDER BY date DESC',
      args: [category]
    });

    return result.rows.map(row => this.mapRowToExpense(row));
  }

  async findByFrequency(frequency: Expense['frequency']): Promise<Expense[]> {
    const result = await this.client.execute({
      sql: 'SELECT * FROM expenses WHERE frequency = ? ORDER BY date DESC',
      args: [frequency]
    });

    return result.rows.map(row => this.mapRowToExpense(row));
  }

  async findByPaidStatus(isPaid: boolean): Promise<Expense[]> {
    const result = await this.client.execute({
      sql: 'SELECT * FROM expenses WHERE is_paid = ? ORDER BY date DESC',
      args: [booleanToNumber(isPaid)]
    });

    return result.rows.map(row => this.mapRowToExpense(row));
  }

  async getUpcoming(months: number = 3): Promise<Expense[]> {
    const endDate = addMonths(new Date(), months);

    const result = await this.client.execute({
      sql: `SELECT * FROM expenses 
            WHERE frequency != 'one-time' 
            AND (next_payment_date IS NULL OR next_payment_date <= ?) 
            ORDER BY next_payment_date ASC`,
      args: [dateToString(endDate)]
    });

    return result.rows.map(row => this.mapRowToExpense(row));
  }

  private mapRowToExpense(row: any): Expense {
    return {
      id: row.id as number,
      amount: row.amount as number,
      category: row.category as string,
      description: row.description as string,
      date: stringToDate(row.date as string),
      frequency: row.frequency as Expense['frequency'],
      nextPaymentDate: row.next_payment_date ? stringToDate(row.next_payment_date as string) : undefined,
      isPaid: numberToBoolean(row.is_paid as number),
      paymentHistory: row.payment_history ? JSON.parse(row.payment_history as string) as PaymentRecord[] : undefined,
      duration: row.duration as number || undefined,
      accountId: row.account_id != null ? (row.account_id as number) : undefined,
      savingsGoalId: row.savings_goal_id != null ? (row.savings_goal_id as number) : undefined
    };
  }
}

class TursoBalanceRepository implements BalanceRepository {
  private client: Client;

  constructor(client: Client) {
    this.client = client;
  }

  async create(balance: Omit<Balance, 'id'>): Promise<Balance> {
    const result = await this.client.execute({
      sql: `INSERT INTO balance (amount, monthly_income, date, projected_amount, real_amount) 
            VALUES (?, ?, ?, ?, ?) RETURNING *`,
      args: [
        balance.amount,
        balance.monthlyIncome,
        dateToString(balance.date),
        balance.projectedAmount || null,
        balance.realAmount || null
      ]
    });

    return this.mapRowToBalance(result.rows[0]);
  }

  async update(balance: Balance): Promise<Balance> {
    await this.client.execute({
      sql: `UPDATE balance SET amount = ?, monthly_income = ?, date = ?, projected_amount = ?, 
            real_amount = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      args: [
        balance.amount,
        balance.monthlyIncome,
        dateToString(balance.date),
        balance.projectedAmount || null,
        balance.realAmount || null,
        balance.id!
      ]
    });

    return balance;
  }

  async delete(id: number): Promise<boolean> {
    try {
      await this.client.execute({
        sql: 'DELETE FROM balance WHERE id = ?',
        args: [id]
      });
      return true;
    } catch {
      return false;
    }
  }

  async findById(id: number): Promise<Balance | undefined> {
    const result = await this.client.execute({
      sql: 'SELECT * FROM balance WHERE id = ?',
      args: [id]
    });

    return result.rows[0] ? this.mapRowToBalance(result.rows[0]) : undefined;
  }

  async findAll(): Promise<Balance[]> {
    const result = await this.client.execute('SELECT * FROM balance ORDER BY date DESC');
    return result.rows.map(row => this.mapRowToBalance(row));
  }

  async getCurrent(): Promise<Balance | undefined> {
    const result = await this.client.execute('SELECT * FROM balance ORDER BY date DESC LIMIT 1');
    return result.rows[0] ? this.mapRowToBalance(result.rows[0]) : undefined;
  }

  async findByMonth(date: Date): Promise<Balance | undefined> {
    const startDate = startOfMonth(date);
    const endDate = endOfMonth(date);

    const result = await this.client.execute({
      sql: 'SELECT * FROM balance WHERE date >= ? AND date <= ? ORDER BY date DESC LIMIT 1',
      args: [dateToString(startDate), dateToString(endDate)]
    });

    return result.rows[0] ? this.mapRowToBalance(result.rows[0]) : undefined;
  }

  async calculateMonthlyBalance(date: Date): Promise<number> {
    const balance = await this.findByMonth(date);
    return balance?.amount || 0;
  }

  private mapRowToBalance(row: any): Balance {
    return {
      id: row.id as number,
      amount: row.amount as number,
      monthlyIncome: row.monthly_income as number,
      date: stringToDate(row.date as string),
      projectedAmount: row.projected_amount as number || undefined,
      realAmount: row.real_amount as number || undefined
    };
  }
}

class TursoSavingsRepository implements SavingsRepository {
  private client: Client;

  constructor(client: Client) {
    this.client = client;
  }

  async create(goal: Omit<SavingsGoal, 'id'>): Promise<SavingsGoal> {
    const result = await this.client.execute({
      sql: `INSERT INTO savings_goals (name, description, target_amount, current_amount, monthly_contribution, start_date, target_date, completed,
            interest_rate, interest_frequency, interest_tax_rate, add_to_expenses) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      args: [
        goal.name,
        goal.description,
        goal.targetAmount,
        goal.currentAmount,
        goal.monthlyContribution,
        dateToString(goal.startDate),
        goal.targetDate ? dateToString(goal.targetDate) : null,
        booleanToNumber(goal.completed),
        goal.interestRate ?? null,
        goal.interestFrequency ?? null,
        goal.interestTaxRate ?? null,
        booleanToNumber(Boolean(goal.addToExpenses))
      ]
    });

    return this.mapRowToSavingsGoal(result.rows[0]);
  }

  async update(goal: SavingsGoal): Promise<SavingsGoal> {
    await this.client.execute({
      sql: `UPDATE savings_goals SET name = ?, description = ?, target_amount = ?, current_amount = ?, 
            monthly_contribution = ?, start_date = ?, target_date = ?, completed = ?,
            interest_rate = ?, interest_frequency = ?, interest_tax_rate = ?, add_to_expenses = ?, updated_at = CURRENT_TIMESTAMP 
            WHERE id = ?`,
      args: [
        goal.name,
        goal.description,
        goal.targetAmount,
        goal.currentAmount,
        goal.monthlyContribution,
        dateToString(goal.startDate),
        goal.targetDate ? dateToString(goal.targetDate) : null,
        booleanToNumber(goal.completed),
        goal.interestRate ?? null,
        goal.interestFrequency ?? null,
        goal.interestTaxRate ?? null,
        booleanToNumber(Boolean(goal.addToExpenses)),
        goal.id!
      ]
    });

    return goal;
  }

  async delete(id: number): Promise<boolean> {
    try {
      await this.client.execute({
        sql: 'DELETE FROM savings_goals WHERE id = ?',
        args: [id]
      });
      return true;
    } catch {
      return false;
    }
  }

  async findById(id: number): Promise<SavingsGoal | undefined> {
    const result = await this.client.execute({
      sql: 'SELECT * FROM savings_goals WHERE id = ?',
      args: [id]
    });

    return result.rows[0] ? this.mapRowToSavingsGoal(result.rows[0]) : undefined;
  }

  async findAll(): Promise<SavingsGoal[]> {
    const result = await this.client.execute('SELECT * FROM savings_goals ORDER BY start_date DESC');
    return result.rows.map(row => this.mapRowToSavingsGoal(row));
  }

  async findByStatus(completed: boolean): Promise<SavingsGoal[]> {
    const result = await this.client.execute({
      sql: 'SELECT * FROM savings_goals WHERE completed = ? ORDER BY start_date DESC',
      args: [booleanToNumber(completed)]
    });

    return result.rows.map(row => this.mapRowToSavingsGoal(row));
  }

  async updateAmount(id: number, amount: number): Promise<SavingsGoal> {
    await this.client.execute({
      sql: 'UPDATE savings_goals SET current_amount = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      args: [amount, id]
    });

    const updated = await this.findById(id);
    return updated!;
  }

  private mapRowToSavingsGoal(row: any): SavingsGoal {
    return mapRowToSavingsGoal(row);
  }
}

function mapRowToSavingsGoal(row: any): SavingsGoal {
  return {
    id: row.id as number,
    name: row.name as string,
    description: row.description as string,
    targetAmount: row.target_amount as number,
    currentAmount: row.current_amount as number,
    monthlyContribution: row.monthly_contribution as number,
    startDate: stringToDate(row.start_date as string),
    targetDate: row.target_date ? stringToDate(row.target_date as string) : undefined,
    completed: numberToBoolean(row.completed as number),
    interestRate: row.interest_rate != null ? (row.interest_rate as number) : undefined,
    interestFrequency: row.interest_frequency ? (row.interest_frequency as SavingsGoal['interestFrequency']) : undefined,
    interestTaxRate: row.interest_tax_rate != null ? (row.interest_tax_rate as number) : undefined,
    addToExpenses: row.add_to_expenses != null ? numberToBoolean(row.add_to_expenses as number) : undefined
  };
}

function mapRowToSavingsMovement(row: any): SavingsMovement {
  return {
    id: row.id as number,
    goalId: row.goal_id as number,
    type: row.type as SavingsMovement['type'],
    amount: row.amount as number,
    date: stringToDate(row.date as string),
    note: row.note ? (row.note as string) : undefined,
    affectsBalance: numberToBoolean(row.affects_balance as number),
    expenseId: row.expense_id != null ? (row.expense_id as number) : undefined,
    accountId: row.account_id != null ? (row.account_id as number) : undefined
  };
}

function mapRowToMonthPlan(row: any): MonthPlan {
  let distribution: MonthPlan['distribution'] = [];
  try {
    distribution = JSON.parse((row.distribution as string) || '[]');
  } catch {
    distribution = [];
  }
  return {
    id: row.id as number,
    month: row.month as string,
    income: row.income != null ? (row.income as number) : undefined,
    distribution,
    updatedAt: row.updated_at ? stringToDate(row.updated_at as string) : new Date(),
    appliedAt: row.applied_at ? stringToDate(row.applied_at as string) : undefined,
    applied: row.applied ? JSON.parse(row.applied as string) : undefined,
    appliedToTotal: row.applied_to_total != null ? (row.applied_to_total as number) : undefined
  };
}

// Columnas de la nómina aplicada (applied_at, applied, applied_to_total)
const appliedArgs = (plan: Omit<MonthPlan, 'id'>) => [
  plan.appliedAt ? dateToString(plan.appliedAt) : null,
  plan.applied ? JSON.stringify(plan.applied) : null,
  plan.appliedToTotal ?? null
];

class TursoMonthPlanRepository implements MonthPlanRepository {
  private client: Client;

  constructor(client: Client) {
    this.client = client;
  }

  async create(plan: Omit<MonthPlan, 'id'>): Promise<MonthPlan> {
    const result = await this.client.execute({
      sql: `INSERT INTO month_plans (month, income, distribution, updated_at, applied_at, applied, applied_to_total)
            VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      args: [plan.month, plan.income ?? null, JSON.stringify(plan.distribution ?? []), dateToString(plan.updatedAt), ...appliedArgs(plan)]
    });
    return mapRowToMonthPlan(result.rows[0]);
  }

  async update(plan: MonthPlan): Promise<MonthPlan> {
    await this.client.execute({
      sql: `UPDATE month_plans SET month = ?, income = ?, distribution = ?, updated_at = ?,
            applied_at = ?, applied = ?, applied_to_total = ? WHERE id = ?`,
      args: [plan.month, plan.income ?? null, JSON.stringify(plan.distribution ?? []), dateToString(plan.updatedAt), ...appliedArgs(plan), plan.id!]
    });
    return plan;
  }

  async delete(id: number): Promise<boolean> {
    try {
      await this.client.execute({ sql: 'DELETE FROM month_plans WHERE id = ?', args: [id] });
      return true;
    } catch {
      return false;
    }
  }

  async findById(id: number): Promise<MonthPlan | undefined> {
    const result = await this.client.execute({ sql: 'SELECT * FROM month_plans WHERE id = ?', args: [id] });
    return result.rows[0] ? mapRowToMonthPlan(result.rows[0]) : undefined;
  }

  async findAll(): Promise<MonthPlan[]> {
    const result = await this.client.execute('SELECT * FROM month_plans ORDER BY month');
    return result.rows.map(row => mapRowToMonthPlan(row));
  }

  async findByMonth(month: string): Promise<MonthPlan | undefined> {
    const result = await this.client.execute({ sql: 'SELECT * FROM month_plans WHERE month = ?', args: [month] });
    return result.rows[0] ? mapRowToMonthPlan(result.rows[0]) : undefined;
  }
}

class TursoSavingsMovementRepository implements SavingsMovementRepository {
  private client: Client;

  constructor(client: Client) {
    this.client = client;
  }

  async create(movement: Omit<SavingsMovement, 'id'>): Promise<SavingsMovement> {
    const result = await this.client.execute({
      sql: `INSERT INTO savings_movements (goal_id, type, amount, date, note, affects_balance, expense_id, account_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      args: [
        movement.goalId,
        movement.type,
        movement.amount,
        dateToString(movement.date),
        movement.note || null,
        booleanToNumber(movement.affectsBalance),
        movement.expenseId ?? null,
        movement.accountId ?? null
      ]
    });

    return mapRowToSavingsMovement(result.rows[0]);
  }

  async update(movement: SavingsMovement): Promise<SavingsMovement> {
    await this.client.execute({
      sql: `UPDATE savings_movements SET goal_id = ?, type = ?, amount = ?, date = ?, note = ?, affects_balance = ?, expense_id = ?,
            account_id = ? WHERE id = ?`,
      args: [
        movement.goalId,
        movement.type,
        movement.amount,
        dateToString(movement.date),
        movement.note || null,
        booleanToNumber(movement.affectsBalance),
        movement.expenseId ?? null,
        movement.accountId ?? null,
        movement.id!
      ]
    });

    return movement;
  }

  async delete(id: number): Promise<boolean> {
    try {
      await this.client.execute({
        sql: 'DELETE FROM savings_movements WHERE id = ?',
        args: [id]
      });
      return true;
    } catch {
      return false;
    }
  }

  async findById(id: number): Promise<SavingsMovement | undefined> {
    const result = await this.client.execute({
      sql: 'SELECT * FROM savings_movements WHERE id = ?',
      args: [id]
    });

    return result.rows[0] ? mapRowToSavingsMovement(result.rows[0]) : undefined;
  }

  async findAll(): Promise<SavingsMovement[]> {
    const result = await this.client.execute('SELECT * FROM savings_movements ORDER BY date DESC, id DESC');
    return result.rows.map(row => mapRowToSavingsMovement(row));
  }

  async findByGoal(goalId: number): Promise<SavingsMovement[]> {
    const result = await this.client.execute({
      sql: 'SELECT * FROM savings_movements WHERE goal_id = ? ORDER BY date DESC, id DESC',
      args: [goalId]
    });

    return result.rows.map(row => mapRowToSavingsMovement(row));
  }

  async deleteByGoal(goalId: number): Promise<void> {
    await this.client.execute({
      sql: 'DELETE FROM savings_movements WHERE goal_id = ?',
      args: [goalId]
    });
  }
}

class TursoAccountRepository implements AccountRepository {
  private client: Client;

  constructor(client: Client) {
    this.client = client;
  }

  async create(account: Omit<Account, 'id'>): Promise<Account> {
    const result = await this.client.execute({
      sql: 'INSERT INTO accounts (name, color, created_at, balance) VALUES (?, ?, ?, ?) RETURNING *',
      args: [account.name, account.color, dateToString(account.createdAt), account.balance ?? null]
    });

    return this.mapRowToAccount(result.rows[0]);
  }

  async update(account: Account): Promise<Account> {
    await this.client.execute({
      sql: 'UPDATE accounts SET name = ?, color = ?, balance = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      args: [account.name, account.color, account.balance ?? null, account.id!]
    });

    return account;
  }

  async delete(id: number): Promise<boolean> {
    try {
      await this.client.execute({
        sql: 'DELETE FROM accounts WHERE id = ?',
        args: [id]
      });
      return true;
    } catch {
      return false;
    }
  }

  async findById(id: number): Promise<Account | undefined> {
    const result = await this.client.execute({
      sql: 'SELECT * FROM accounts WHERE id = ?',
      args: [id]
    });

    return result.rows[0] ? this.mapRowToAccount(result.rows[0]) : undefined;
  }

  async findAll(): Promise<Account[]> {
    const result = await this.client.execute('SELECT * FROM accounts');
    // Mismo orden que en local (localeCompare respeta acentos y mayúsculas)
    return result.rows
      .map(row => this.mapRowToAccount(row))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  private mapRowToAccount(row: any): Account {
    return {
      id: row.id as number,
      name: row.name as string,
      color: row.color as string,
      createdAt: stringToDate(row.created_at as string),
      balance: row.balance != null ? (row.balance as number) : undefined
    };
  }
}

class TursoBudgetRepository implements BudgetRepository {
  private client: Client;

  constructor(client: Client) {
    this.client = client;
  }

  async create(budget: Omit<CategoryBudget, 'id'>): Promise<CategoryBudget> {
    const result = await this.client.execute({
      sql: 'INSERT INTO category_budgets (category, monthly_budget, updated_at) VALUES (?, ?, ?) RETURNING *',
      args: [budget.category, budget.monthlyBudget, dateToString(budget.updatedAt ?? new Date())]
    });
    return mapRowToBudget(result.rows[0]);
  }

  async update(budget: CategoryBudget): Promise<CategoryBudget> {
    await this.client.execute({
      sql: 'UPDATE category_budgets SET category = ?, monthly_budget = ?, updated_at = ? WHERE id = ?',
      args: [budget.category, budget.monthlyBudget, dateToString(budget.updatedAt ?? new Date()), budget.id!]
    });
    return budget;
  }

  async delete(id: number): Promise<boolean> {
    try {
      await this.client.execute({ sql: 'DELETE FROM category_budgets WHERE id = ?', args: [id] });
      return true;
    } catch {
      return false;
    }
  }

  async findById(id: number): Promise<CategoryBudget | undefined> {
    const result = await this.client.execute({ sql: 'SELECT * FROM category_budgets WHERE id = ?', args: [id] });
    return result.rows[0] ? mapRowToBudget(result.rows[0]) : undefined;
  }

  async findAll(): Promise<CategoryBudget[]> {
    const result = await this.client.execute('SELECT * FROM category_budgets');
    return result.rows.map(row => mapRowToBudget(row));
  }

  async findByCategory(category: string): Promise<CategoryBudget | undefined> {
    const result = await this.client.execute({ sql: 'SELECT * FROM category_budgets WHERE category = ?', args: [category] });
    return result.rows[0] ? mapRowToBudget(result.rows[0]) : undefined;
  }
}

function mapRowToBudget(row: any): CategoryBudget {
  return {
    id: row.id as number,
    category: row.category as string,
    monthlyBudget: Number(row.monthly_budget),
    updatedAt: stringToDate(row.updated_at as string)
  };
}

async function insertBudgets(client: Client, budgets: CategoryBudget[]): Promise<void> {
  for (const budget of budgets) {
    await client.execute({
      sql: 'INSERT OR REPLACE INTO category_budgets (id, category, monthly_budget, updated_at) VALUES (?, ?, ?, ?)',
      args: [budget.id ?? null, budget.category, Number(budget.monthlyBudget) || 0, dateToString(budget.updatedAt ?? new Date())]
    });
  }
}

function mapRowToMovement(row: any): AccountMovement {
  return {
    id: row.id as number,
    type: row.type as AccountMovement['type'],
    amount: Number(row.amount),
    date: stringToDate(row.date as string),
    description: (row.description as string) ?? '',
    accountId: row.account_id != null ? (row.account_id as number) : undefined,
    toAccountId: row.to_account_id != null ? (row.to_account_id as number) : undefined,
    appliedToTotal: Boolean(row.applied_to_total),
    createdAt: stringToDate(row.created_at as string)
  };
}

function movementArgs(m: Omit<AccountMovement, 'id'>) {
  return [
    m.type,
    Number(m.amount) || 0,
    dateToString(m.date),
    m.description ?? '',
    m.accountId ?? null,
    m.toAccountId ?? null,
    booleanToNumber(Boolean(m.appliedToTotal)),
    dateToString(m.createdAt ?? new Date())
  ];
}

class TursoMovementRepository implements MovementRepository {
  constructor(private client: Client) {}

  async create(m: Omit<AccountMovement, 'id'>): Promise<AccountMovement> {
    const result = await this.client.execute({
      sql: `INSERT INTO account_movements (type, amount, date, description, account_id, to_account_id, applied_to_total, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      args: movementArgs(m)
    });
    return mapRowToMovement(result.rows[0]);
  }

  async update(m: AccountMovement): Promise<AccountMovement> {
    await this.client.execute({
      sql: `UPDATE account_movements SET type = ?, amount = ?, date = ?, description = ?, account_id = ?, to_account_id = ?,
            applied_to_total = ?, created_at = ? WHERE id = ?`,
      args: [...movementArgs(m), m.id!]
    });
    return m;
  }

  async delete(id: number): Promise<boolean> {
    try {
      await this.client.execute({ sql: 'DELETE FROM account_movements WHERE id = ?', args: [id] });
      return true;
    } catch {
      return false;
    }
  }

  async findById(id: number): Promise<AccountMovement | undefined> {
    const result = await this.client.execute({ sql: 'SELECT * FROM account_movements WHERE id = ?', args: [id] });
    return result.rows[0] ? mapRowToMovement(result.rows[0]) : undefined;
  }

  async findAll(): Promise<AccountMovement[]> {
    const result = await this.client.execute('SELECT * FROM account_movements');
    return result.rows.map(row => mapRowToMovement(row));
  }
}

async function insertMovements(client: Client, movements: AccountMovement[]): Promise<void> {
  for (const m of movements) {
    await client.execute({
      sql: `INSERT INTO account_movements (id, type, amount, date, description, account_id, to_account_id, applied_to_total, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [m.id ?? null, ...movementArgs(m)]
    });
  }
}

function mapRowToCategory(row: any): CustomCategory {
  return {
    id: row.id as number,
    name: row.name as string,
    icon: row.icon as string,
    color: row.color as string,
    createdAt: stringToDate(row.created_at as string)
  };
}

class TursoCategoryRepository implements CategoryRepository {
  constructor(private client: Client) {}

  async create(c: Omit<CustomCategory, 'id'>): Promise<CustomCategory> {
    const result = await this.client.execute({
      sql: 'INSERT INTO custom_categories (name, icon, color, created_at) VALUES (?, ?, ?, ?) RETURNING *',
      args: [c.name, c.icon, c.color, dateToString(c.createdAt ?? new Date())]
    });
    return mapRowToCategory(result.rows[0]);
  }

  async update(c: CustomCategory): Promise<CustomCategory> {
    await this.client.execute({
      sql: 'UPDATE custom_categories SET name = ?, icon = ?, color = ? WHERE id = ?',
      args: [c.name, c.icon, c.color, c.id!]
    });
    return c;
  }

  async delete(id: number): Promise<boolean> {
    try {
      await this.client.execute({ sql: 'DELETE FROM custom_categories WHERE id = ?', args: [id] });
      return true;
    } catch {
      return false;
    }
  }

  async findById(id: number): Promise<CustomCategory | undefined> {
    const result = await this.client.execute({ sql: 'SELECT * FROM custom_categories WHERE id = ?', args: [id] });
    return result.rows[0] ? mapRowToCategory(result.rows[0]) : undefined;
  }

  async findAll(): Promise<CustomCategory[]> {
    const result = await this.client.execute('SELECT * FROM custom_categories');
    return result.rows.map(row => mapRowToCategory(row));
  }
}

async function insertCategories(client: Client, categories: CustomCategory[]): Promise<void> {
  for (const c of categories) {
    await client.execute({
      sql: 'INSERT OR REPLACE INTO custom_categories (id, name, icon, color, created_at) VALUES (?, ?, ?, ?, ?)',
      args: [c.id ?? null, c.name, c.icon, c.color, dateToString(c.createdAt ?? new Date())]
    });
  }
}

class TursoDatabaseOperations implements DatabaseOperations {
  private client: Client;

  constructor(client: Client) {
    this.client = client;
  }

  async exportData(): Promise<Record<string, any[]>> {
    const data: Record<string, any[]> = {};

    // Exportar expenses
    const expensesResult = await this.client.execute('SELECT * FROM expenses');
    data.expenses = expensesResult.rows.map(row => ({
      id: row.id,
      amount: row.amount,
      category: row.category,
      description: row.description,
      date: stringToDate(row.date as string),
      frequency: row.frequency,
      nextPaymentDate: row.next_payment_date ? stringToDate(row.next_payment_date as string) : undefined,
      isPaid: numberToBoolean(row.is_paid as number),
      paymentHistory: row.payment_history ? JSON.parse(row.payment_history as string) : undefined,
      duration: row.duration || undefined,
      accountId: row.account_id != null ? row.account_id : undefined,
      savingsGoalId: row.savings_goal_id != null ? row.savings_goal_id : undefined
    }));

    // Exportar balance
    const balanceResult = await this.client.execute('SELECT * FROM balance');
    data.balance = balanceResult.rows.map(row => ({
      id: row.id,
      amount: row.amount,
      monthlyIncome: row.monthly_income,
      date: stringToDate(row.date as string),
      projectedAmount: row.projected_amount || undefined,
      realAmount: row.real_amount || undefined
    }));

    // Exportar savings
    const savingsResult = await this.client.execute('SELECT * FROM savings_goals');
    data.savings = savingsResult.rows.map(row => mapRowToSavingsGoal(row));

    // Exportar movimientos de ahorro
    const movementsResult = await this.client.execute('SELECT * FROM savings_movements');
    data.savingsMovements = movementsResult.rows.map(row => mapRowToSavingsMovement(row));

    // Exportar planes de meses futuros
    const plansResult = await this.client.execute('SELECT * FROM month_plans');
    data.monthPlans = plansResult.rows.map(row => mapRowToMonthPlan(row));

    // Exportar accounts
    const accountsResult = await this.client.execute('SELECT * FROM accounts');
    data.accounts = accountsResult.rows.map(row => ({
      id: row.id,
      name: row.name,
      color: row.color,
      createdAt: stringToDate(row.created_at as string),
      balance: row.balance != null ? row.balance : undefined
    }));

    // Exportar presupuestos
    const budgetsResult = await this.client.execute('SELECT * FROM category_budgets');
    data.budgets = budgetsResult.rows.map(row => mapRowToBudget(row));

    // Exportar ingresos, traspasos y categorías propias
    data.movements = (await this.client.execute('SELECT * FROM account_movements')).rows.map(row => mapRowToMovement(row));
    data.categories = (await this.client.execute('SELECT * FROM custom_categories')).rows.map(row => mapRowToCategory(row));

    return data;
  }

  async importData(data: Record<string, any[]>): Promise<void> {
    // Limpiar tablas existentes. Los presupuestos solo se reemplazan si vienen en los datos
    // (las copias de seguridad antiguas no los traen)
    await this.clearData();

    // Importar expenses
    if (data.expenses) {
      for (const expense of data.expenses) {
        await this.client.execute({
          sql: `INSERT INTO expenses (id, amount, category, description, date, frequency, next_payment_date, is_paid, payment_history, duration, account_id, savings_goal_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            expense.id ?? null,
            expense.amount,
            expense.category,
            expense.description,
            dateToString(expense.date),
            expense.frequency,
            expense.nextPaymentDate ? dateToString(expense.nextPaymentDate) : null,
            booleanToNumber(expense.isPaid),
            expense.paymentHistory ? JSON.stringify(expense.paymentHistory) : null,
            expense.duration || null,
            expense.accountId ?? null,
            expense.savingsGoalId ?? null
          ]
        });
      }
    }

    // Importar balance
    if (data.balance) {
      for (const balance of data.balance) {
        await this.client.execute({
          sql: `INSERT INTO balance (amount, monthly_income, date, projected_amount, real_amount) 
                VALUES (?, ?, ?, ?, ?)`,
          args: [
            balance.amount,
            balance.monthlyIncome,
            dateToString(balance.date),
            balance.projectedAmount || null,
            balance.realAmount || null
          ]
        });
      }
    }

    // Importar savings conservando el id: savings_movements.goal_id apunta a él
    if (data.savings) {
      for (const saving of data.savings) {
        await this.client.execute({
          sql: `INSERT INTO savings_goals (id, name, description, target_amount, current_amount, monthly_contribution, start_date, target_date, completed,
                interest_rate, interest_frequency, interest_tax_rate, add_to_expenses) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            saving.id ?? null,
            saving.name,
            saving.description,
            saving.targetAmount,
            saving.currentAmount,
            saving.monthlyContribution,
            dateToString(saving.startDate),
            saving.targetDate ? dateToString(saving.targetDate) : null,
            booleanToNumber(saving.completed),
            saving.interestRate ?? null,
            saving.interestFrequency ?? null,
            saving.interestTaxRate ?? null,
            booleanToNumber(Boolean(saving.addToExpenses))
          ]
        });
      }
    }

    // Importar movimientos de ahorro
    if (data.savingsMovements) {
      for (const movement of data.savingsMovements) {
        await this.client.execute({
          sql: `INSERT INTO savings_movements (goal_id, type, amount, date, note, affects_balance, expense_id, account_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            movement.goalId,
            movement.type,
            movement.amount,
            dateToString(movement.date),
            movement.note || null,
            booleanToNumber(Boolean(movement.affectsBalance)),
            movement.expenseId ?? null,
            movement.accountId ?? null
          ]
        });
      }
    }

    // Importar accounts conservando el id: expenses.account_id apunta a él
    if (data.accounts) {
      for (const account of data.accounts) {
        await this.client.execute({
          sql: 'INSERT INTO accounts (id, name, color, created_at, balance) VALUES (?, ?, ?, ?, ?)',
          args: [
            account.id ?? null,
            account.name,
            account.color,
            dateToString(account.createdAt ?? new Date()),
            account.balance ?? null
          ]
        });
      }
    }

    // Importar planes de meses futuros
    if (data.monthPlans) {
      for (const plan of data.monthPlans) {
        await this.client.execute({
          sql: `INSERT INTO month_plans (month, income, distribution, updated_at, applied_at, applied, applied_to_total)
                VALUES (?, ?, ?, ?, ?, ?, ?)`,
          args: [
            plan.month,
            plan.income ?? null,
            JSON.stringify(Array.isArray(plan.distribution) ? plan.distribution : []),
            dateToString(plan.updatedAt ?? new Date()),
            ...appliedArgs(plan)
          ]
        });
      }
    }

    // Importar presupuestos
    if (data.budgets) {
      await this.client.execute('DELETE FROM category_budgets');
      await insertBudgets(this.client, data.budgets);
    }

    // Ingresos, traspasos y categorías propias: solo si vienen en los datos
    if (data.movements) {
      await this.client.execute('DELETE FROM account_movements');
      await insertMovements(this.client, data.movements);
    }
    if (data.categories) {
      await this.client.execute('DELETE FROM custom_categories');
      await insertCategories(this.client, data.categories);
    }
  }

  private async clearData(): Promise<void> {
    await this.client.execute('DELETE FROM expenses');
    await this.client.execute('DELETE FROM balance');
    await this.client.execute('DELETE FROM savings_goals');
    await this.client.execute('DELETE FROM savings_movements');
    await this.client.execute('DELETE FROM month_plans');
    await this.client.execute('DELETE FROM accounts');
  }

  async clearAll(): Promise<void> {
    await this.clearData();
    await this.client.execute('DELETE FROM category_budgets');
    await this.client.execute('DELETE FROM account_movements');
    await this.client.execute('DELETE FROM custom_categories');
  }

  async backup(): Promise<string> {
    const data = await this.exportData();
    return JSON.stringify(data, (_key, value) => {
      if (value instanceof Date) {
        return { __type: 'Date', value: value.toISOString() };
      }
      return value;
    }, 2);
  }

  async restore(backupData: string): Promise<void> {
    const data = JSON.parse(backupData, (_key, value) => {
      if (value && typeof value === 'object' && value.__type === 'Date') {
        return new Date(value.value);
      }
      return value;
    });
    await this.importData(data);
  }
}

export class TursoRepository implements DatabaseRepository {
  public expenses: ExpenseRepository;
  public balance: BalanceRepository;
  public savings: SavingsRepository;
  public accounts: AccountRepository;
  public savingsMovements: SavingsMovementRepository;
  public monthPlans: MonthPlanRepository;
  public budgets: BudgetRepository;
  public movements: MovementRepository;
  public categories: CategoryRepository;
  public operations: DatabaseOperations;

  constructor(client: Client) {
    this.expenses = new TursoExpenseRepository(client);
    this.balance = new TursoBalanceRepository(client);
    this.savings = new TursoSavingsRepository(client);
    this.accounts = new TursoAccountRepository(client);
    this.savingsMovements = new TursoSavingsMovementRepository(client);
    this.monthPlans = new TursoMonthPlanRepository(client);
    this.budgets = new TursoBudgetRepository(client);
    this.movements = new TursoMovementRepository(client);
    this.categories = new TursoCategoryRepository(client);
    this.operations = new TursoDatabaseOperations(client);
  }

  async exportData(): Promise<Record<string, any[]>> {
    return this.operations.exportData();
  }

  async importData(data: Record<string, any[]>): Promise<void> {
    return this.operations.importData(data);
  }

  async clearAll(): Promise<void> {
    return this.operations.clearAll();
  }

  async backup(): Promise<string> {
    return this.operations.backup();
  }

  async restore(backupData: string): Promise<void> {
    return this.operations.restore(backupData);
  }
}