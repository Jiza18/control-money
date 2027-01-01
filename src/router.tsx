import { createBrowserRouter, Navigate } from 'react-router-dom';
import App from './App';
import HomePage from './features/home/HomePage';
import ExpensesPage from './features/expenses/ExpensesPage';
import SavingsPage from './features/savings/SavingsPage';
import SettingsPage from './features/settings/SettingsPage';
import OAuth2Callback from './features/settings/OAuth2Callback';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <App />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'expenses', element: <ExpensesPage /> },
      { path: 'savings', element: <SavingsPage /> },
      { path: 'configuration', element: <SettingsPage /> },
      // Rutas que ya no existen (p. ej. /investments) llevan a Inicio
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
  {
    path: '/oauth-callback',
    element: <OAuth2Callback />,
  },
]);
