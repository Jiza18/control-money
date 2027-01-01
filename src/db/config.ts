import { openDB, IDBPDatabase, OpenDBCallbacks, StoreNames } from 'idb';

export interface PaymentRecord {
  date: Date;
  isPaid: boolean;
  amount?: number; // Cantidad específica para este mes (solo para gastos mensuales)
  // Al pagarlo se descontó del saldo de esta cuenta; al desmarcarlo se devuelve exactamente esto
  deductedFrom?: number;
  deductedAmount?: number;
}

export interface Expense {
  id?: number;
  amount: number;
  category: string;
  description: string;
  date: Date;
  frequency: 'one-time' | 'monthly' | 'bi-monthly' | 'quarterly' | 'annual';
  nextPaymentDate?: Date;
  isPaid: boolean;
  paymentHistory?: PaymentRecord[];
  duration?: number; // Duración en meses para gastos recurrentes
  accountId?: number; // Cuenta con la que se paga el gasto (opcional)
  savingsGoalId?: number; // Aporte mensual de una meta de ahorro: marcarlo pagado aporta a la meta
}

export interface Account {
  id?: number;
  name: string;
  color: string; // Color hex para la etiqueta
  createdAt: Date;
  // Dinero en la cuenta. Sin definir = no se lleva su saldo. Con alguna cuenta con saldo,
  // el saldo actual global (Balance.amount) pasa a ser la suma de las cuentas.
  balance?: number;
}

export interface Balance {
  id?: number;
  amount: number;
  monthlyIncome: number;
  date: Date;
  projectedAmount?: number;
  realAmount?: number;
}

export interface SavingsGoal {
  id?: number;
  name: string;
  description: string;
  targetAmount: number;
  currentAmount: number;
  monthlyContribution: number;
  startDate: Date;
  targetDate?: Date;
  completed: boolean;
  // Ahorro con interés compuesto (cuenta remunerada, depósito...). Sin interestRate es un ahorro manual.
  interestRate?: number; // Tipo de interés anual en porcentaje (TIN)
  interestFrequency?: InterestFrequency; // Cada cuánto capitaliza el banco los intereses
  interestTaxRate?: number; // Retención sobre los intereses en porcentaje (0 si no hay)
  addToExpenses?: boolean; // Mostrar el aporte mensual como gasto fijo (categoría Ahorro) en Gastos
}

export type InterestFrequency = 'annual' | 'semi-annual' | 'quarterly' | 'monthly';

// Movimiento de un ahorro. El saldo de la meta (currentAmount) se mantiene al aplicar cada movimiento.
export interface SavingsMovement {
  id?: number;
  goalId: number;
  type: 'deposit' | 'withdrawal' | 'interest';
  amount: number; // Siempre positivo; el tipo decide el signo
  date: Date;
  note?: string;
  affectsBalance: boolean; // Si se descontó (aportación) o sumó (retirada) al saldo actual
  expenseId?: number; // Gasto de aporte mensual que pagó esta aportación (ver Expense.savingsGoalId)
  accountId?: number; // Cuenta de la que salió (aportación) o a la que volvió (retirada) el dinero
}

// Plan de un mes futuro: nómina prevista y cuánto se reparte a cada cuenta
export interface MonthPlan {
  id?: number;
  month: string; // 'yyyy-MM'
  income?: number; // Nómina del mes; sin definir se usa Balance.monthlyIncome como estimado
  distribution: { accountId: number; amount: number }[];
  updatedAt: Date;
  // Nómina aplicada a los saldos reales («Ha llegado la nómina»): lo sumado a cada cuenta,
  // o al saldo global si no hay saldos por cuenta. Con appliedAt y sin importes = ya estaba en los saldos.
  appliedAt?: Date;
  applied?: { accountId: number; amount: number }[];
  appliedToTotal?: number;
}

// Entrada de dinero fuera de la nómina (Bizum, reembolso, guardias...) o traspaso entre cuentas.
// Guarda a qué se aplicó para poder deshacerlo exactamente.
export interface AccountMovement {
  id?: number;
  type: 'income' | 'transfer';
  amount: number; // Siempre positivo
  date: Date;
  description: string;
  accountId?: number; // Ingreso: cuenta que lo recibe. Traspaso: cuenta de origen
  toAccountId?: number; // Traspaso: cuenta de destino
  appliedToTotal?: boolean; // Ingreso sin saldos por cuenta: se sumó al saldo actual global
  createdAt: Date;
}

// Categoría creada por el usuario (las de serie están en src/lib/categories.ts)
export interface CustomCategory {
  id?: number;
  name: string;
  icon: string; // Clave de CATEGORY_ICONS
  color: string; // #RRGGBB
  createdAt: Date;
}

export interface CategoryBudget {
  id?: number;
  category: string;
  monthlyBudget: number;
  updatedAt: Date;
}

export interface AIConfig {
  id?: number;
  apiKey: string;
  updatedAt: Date;
}

const DB_NAME = 'expense-tracker';
const DB_VERSION = 82; // v82: added monthPlans store

// Configuración de BD en la nube (guardada localmente en IndexedDB)
export interface CloudDbConfig {
  id?: number;
  provider: 'turso';
  url: string;
  authToken: string;
  updatedAt: Date;
}

// Definición de tipos para la base de datos
export type ExpenseDB = {
  expenses: {
    key: number;
    value: Expense;
    indexes: { 'date': Date; 'category': string; 'frequency': string; 'isPaid': boolean };
  };
  balance: {
    key: number;
    value: Balance;
    indexes: { 'date': Date };
  };
  savings: {
    key: number;
    value: SavingsGoal;
    indexes: { 'startDate': Date; 'completed': boolean };
  };
  dbConfig: {
    key: number;
    value: CloudDbConfig;
    indexes: { 'provider': string; 'updatedAt': Date };
  };
  budgets: {
    key: number;
    value: CategoryBudget;
    indexes: { 'category': string; 'updatedAt': Date };
  };
  aiConfig: {
    key: number;
    value: AIConfig;
    indexes: { 'updatedAt': Date };
  };
  accounts: {
    key: number;
    value: Account;
    indexes: { 'name': string; 'createdAt': Date };
  };
  savingsMovements: {
    key: number;
    value: SavingsMovement;
    indexes: { 'goalId': number; 'date': Date };
  };
  monthPlans: {
    key: number;
    value: MonthPlan;
    indexes: { 'month': string };
  };
  movements: {
    key: number;
    value: AccountMovement;
    indexes: { 'date': Date; 'type': string };
  };
  categories: {
    key: number;
    value: CustomCategory;
    indexes: { 'name': string };
  };
};

// Función para crear o actualizar el store de expenses
function setupExpensesStore(db: IDBPDatabase<ExpenseDB> | IDBDatabase) {
  if (!db.objectStoreNames.contains('expenses')) {
    const expenseStore = db.createObjectStore('expenses', { keyPath: 'id', autoIncrement: true });
    expenseStore.createIndex('date', 'date');
    expenseStore.createIndex('category', 'category');
    expenseStore.createIndex('frequency', 'frequency');
    expenseStore.createIndex('isPaid', 'isPaid');
  }
}

// Función para crear o actualizar el store de balance
function setupBalanceStore(db: IDBPDatabase<ExpenseDB> | IDBDatabase) {
  if (!db.objectStoreNames.contains('balance')) {
    const balanceStore = db.createObjectStore('balance', { keyPath: 'id', autoIncrement: true });
    balanceStore.createIndex('date', 'date');
  }
}

// Función para crear o actualizar el store de savings
function setupSavingsStore(db: IDBPDatabase<ExpenseDB> | IDBDatabase) {
  if (!db.objectStoreNames.contains('savings')) {
    const savingsStore = db.createObjectStore('savings', { keyPath: 'id', autoIncrement: true });
    savingsStore.createIndex('startDate', 'startDate');
    savingsStore.createIndex('completed', 'completed');
  }
}

// Store para configuración de BD en la nube (persistida localmente)
function setupDbConfigStore(db: IDBPDatabase<ExpenseDB> | IDBDatabase) {
  if (!db.objectStoreNames.contains('dbConfig')) {
    const configStore = db.createObjectStore('dbConfig', { keyPath: 'id', autoIncrement: true });
    configStore.createIndex('provider', 'provider');
    configStore.createIndex('updatedAt', 'updatedAt');
  }
}

// Store para presupuestos por categoría
function setupBudgetsStore(db: IDBPDatabase<ExpenseDB> | IDBDatabase) {
  if (!db.objectStoreNames.contains('budgets')) {
    const store = db.createObjectStore('budgets', { keyPath: 'id', autoIncrement: true });
    store.createIndex('category', 'category');
    store.createIndex('updatedAt', 'updatedAt');
  }
}

// Store para configuración de IA
function setupAIConfigStore(db: IDBPDatabase<ExpenseDB> | IDBDatabase) {
  if (!db.objectStoreNames.contains('aiConfig')) {
    const store = db.createObjectStore('aiConfig', { keyPath: 'id', autoIncrement: true });
    store.createIndex('updatedAt', 'updatedAt');
  }
}

// Store para cuentas (métodos de pago)
function setupAccountsStore(db: IDBPDatabase<ExpenseDB> | IDBDatabase) {
  if (!db.objectStoreNames.contains('accounts')) {
    const store = db.createObjectStore('accounts', { keyPath: 'id', autoIncrement: true });
    store.createIndex('name', 'name');
    store.createIndex('createdAt', 'createdAt');
  }
}

// Store para movimientos de ahorro (aportaciones, retiradas e intereses)
function setupSavingsMovementsStore(db: IDBPDatabase<ExpenseDB> | IDBDatabase) {
  if (!db.objectStoreNames.contains('savingsMovements')) {
    const store = db.createObjectStore('savingsMovements', { keyPath: 'id', autoIncrement: true });
    store.createIndex('goalId', 'goalId');
    store.createIndex('date', 'date');
  }
}

// Store para los planes de meses futuros (nómina y reparto por cuenta)
function setupMonthPlansStore(db: IDBPDatabase<ExpenseDB> | IDBDatabase) {
  if (!db.objectStoreNames.contains('monthPlans')) {
    const store = db.createObjectStore('monthPlans', { keyPath: 'id', autoIncrement: true });
    store.createIndex('month', 'month', { unique: true });
  }
}

// Ingresos extra y traspasos entre cuentas
function setupMovementsStore(db: IDBPDatabase<ExpenseDB> | IDBDatabase) {
  if (!db.objectStoreNames.contains('movements')) {
    const store = db.createObjectStore('movements', { keyPath: 'id', autoIncrement: true });
    store.createIndex('date', 'date');
    store.createIndex('type', 'type');
  }
}

// Categorías propias
function setupCategoriesStore(db: IDBPDatabase<ExpenseDB> | IDBDatabase) {
  if (!db.objectStoreNames.contains('categories')) {
    const store = db.createObjectStore('categories', { keyPath: 'id', autoIncrement: true });
    store.createIndex('name', 'name', { unique: true });
  }
}

// Función para manejar la migración de datos después de la actualización
// async function handlePostUpgradeMigrations(db: IDBPDatabase<ExpenseDB>, oldVersion: number) {
//   try {
//     // Migración de expenses (versión < 3)
//     if (oldVersion < 3) {
//       const tx = db.transaction('expenses', 'readwrite');
//       const store = tx.objectStore('expenses');
//       const expenses = await store.getAll();
//       
//       for (const expense of expenses) {
//         if (!expense.paymentHistory) {
//           expense.paymentHistory = [];
//           if (expense.isPaid && expense.nextPaymentDate) {
//             expense.paymentHistory.push({
//               date: new Date(expense.nextPaymentDate),
//               isPaid: true
//             });
//           }
//           await store.put(expense);
//         }
//       }
//       await tx.done;
//     }
// 
//     // Migración de balance (versión < 2)
//     if (oldVersion < 2) {
//       const tx = db.transaction('balance', 'readwrite');
//       const store = tx.objectStore('balance');
//       const balances = await store.getAll();
//       
//       for (const balance of balances) {
//         balance.monthlyIncome = balance.monthlyIncome || 0;
//         await store.put(balance);
//       }
//       await tx.done;
//     }
//   } catch (error) {
//     console.error('Error during post-upgrade migrations:', error);
//     throw error;
//   }
// }

// Función para eliminar completamente la base de datos
export async function deleteDatabase(): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    
    request.onsuccess = () => {
      console.log(`Base de datos ${DB_NAME} eliminada correctamente`);
      resolve(true);
    };
    
    request.onerror = (event) => {
      console.error(`Error al eliminar la base de datos ${DB_NAME}:`, event);
      reject(new Error(`No se pudo eliminar la base de datos: ${(event.target as any).error}`));
    };
    
    request.onblocked = (_event) => {
      console.warn(`La eliminación de la base de datos ${DB_NAME} está bloqueada, cerrando conexiones...`);
      // Intentamos resolver de todos modos, ya que el usuario puede intentar inicializar después
      resolve(false);
    };
  });
}

const REQUIRED_STORES: StoreNames<ExpenseDB>[] = [
  'expenses', 'balance', 'savings', 'dbConfig', 'budgets', 'aiConfig', 'accounts',
  'savingsMovements', 'monthPlans', 'movements', 'categories',
];

// Stores de funciones eliminadas: se borran en el siguiente upgrade (sheetConfig = Google Sheets)
const OBSOLETE_STORES = ['sheetConfig'];

// Versión con la que se abre la BD. Parte de DB_VERSION, pero queda por encima
// si initDB() ha tenido que subirla para crear stores que faltaban.
let dbVersion = DB_VERSION;

function setupAllStores(db: IDBPDatabase<ExpenseDB>) {
  setupExpensesStore(db);
  setupBalanceStore(db);
  setupSavingsStore(db);
  setupDbConfigStore(db);
  setupBudgetsStore(db);
  setupAIConfigStore(db);
  setupAccountsStore(db);
  setupSavingsMovementsStore(db);
  setupMonthPlansStore(db);
  setupMovementsStore(db);
  setupCategoriesStore(db);
}

function getMissingStores(db: IDBPDatabase<ExpenseDB>) {
  return REQUIRED_STORES.filter((s) => !db.objectStoreNames.contains(s));
}

function getObsoleteStores(db: IDBPDatabase<ExpenseDB>) {
  return OBSOLETE_STORES.filter((s) => (db.objectStoreNames as DOMStringList).contains(s));
}

// Abre la BD en `version`, creando los stores que falten si hay upgrade. Si la BD ya está
// en una versión superior, la abre en la que tenga. La conexión se cierra sola cuando un
// upgrade o un borrado la necesitan, para no dejarlos bloqueados.
async function openExpenseDB(version: number): Promise<IDBPDatabase<ExpenseDB>> {
  let db: IDBPDatabase<ExpenseDB> | undefined;
  const callbacks: OpenDBCallbacks<ExpenseDB> = {
    upgrade(database, oldVersion, newVersion) {
      console.log(`Upgrading database from version ${oldVersion} to ${newVersion}`);
      setupAllStores(database);
      const raw = database as unknown as IDBDatabase;
      for (const store of OBSOLETE_STORES) {
        if (raw.objectStoreNames.contains(store)) raw.deleteObjectStore(store);
      }
    },
    blocked() {
      console.warn(`La apertura de ${DB_NAME} está esperando a que se cierre otra conexión (¿otra pestaña abierta?)`);
    },
    blocking() {
      db?.close();
    },
  };

  try {
    db = await openDB<ExpenseDB>(DB_NAME, version, callbacks);
  } catch (error) {
    if ((error as DOMException)?.name !== 'VersionError') throw error;
    db = await openDB<ExpenseDB>(DB_NAME, undefined, callbacks);
  }
  dbVersion = Math.max(dbVersion, db.version);
  return db;
}

export async function initDB() {
  try {
    console.log(`Iniciando apertura de base de datos ${DB_NAME} versión ${dbVersion}`);

    let db = await openExpenseDB(dbVersion);

    const missing = getMissingStores(db);
    const obsolete = getObsoleteStores(db);
    if (missing.length > 0 || obsolete.length > 0) {
      // Los stores solo se pueden crear o borrar dentro de un upgrade: se sube una versión y
      // upgrade() crea los que faltan y borra los obsoletos. El resto de datos no se toca.
      console.warn(`Stores faltantes (${missing.join(', ') || 'ninguno'}) u obsoletos (${obsolete.join(', ') || 'ninguno'}), actualizando...`);
      const nextVersion = db.version + 1;
      db.close();
      db = await openExpenseDB(nextVersion);

      const stillMissing = getMissingStores(db);
      if (stillMissing.length > 0) {
        throw new Error(`No se pudieron crear los stores: ${stillMissing.join(', ')}`);
      }
    }

    console.log(`Stores disponibles: ${Array.from(db.objectStoreNames).join(', ')}`);
    return db;
  } catch (error) {
    console.error('Error al inicializar la base de datos:', error);
    throw error;
  }
}

export async function getDB(): Promise<IDBPDatabase<ExpenseDB>> {
  return openExpenseDB(dbVersion);
}

// Función para reiniciar la base de datos (eliminar y volver a crear)
export async function resetDatabase(): Promise<IDBPDatabase<ExpenseDB>> {
  try {
    console.log('Iniciando reinicio de la base de datos...');
    
    // Primero intentamos eliminar la base de datos existente
    await deleteDatabase();
    
    // Esperamos un momento para asegurarnos de que se complete la eliminación
    await new Promise(resolve => setTimeout(resolve, 500));
    
    // Inicializamos la base de datos nuevamente
    console.log('Creando nueva base de datos...');
    const db = await initDB();
    
    console.log('Base de datos reiniciada correctamente');
    return db;
  } catch (error) {
    console.error('Error al reiniciar la base de datos:', error);
    throw error;
  }
}