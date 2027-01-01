import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import LogoMark from '../shell/LogoMark';
import { saveGoogleSheetsConfig } from '../../db/googleSheetsService';

// Se renderiza fuera de <App />: el tema ya lo aplica el script de index.html
export default function OAuth2Callback() {
  useEffect(() => {
    const handleOAuthCallback = async () => {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const code = urlParams.get('code');
        if (!code) throw new Error('No se recibió el código de autorización');

        // Intercambiar el código por tokens
        const response = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code,
            client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID || '',
            client_secret: import.meta.env.VITE_GOOGLE_CLIENT_SECRET || '',
            redirect_uri: `${window.location.origin}/oauth-callback`,
            grant_type: 'authorization_code',
          }),
        });
        if (!response.ok) throw new Error('Error al obtener los tokens');
        const data = await response.json();

        await saveGoogleSheetsConfig({
          accessToken: data.access_token,
          refreshToken: data.refresh_token,
          tokenExpiry: new Date(Date.now() + data.expires_in * 1000),
          clientId: import.meta.env.VITE_GOOGLE_CLIENT_ID || '',
          clientSecret: import.meta.env.VITE_GOOGLE_CLIENT_SECRET || '',
          spreadsheetId: import.meta.env.VITE_GOOGLE_SHEET_ID,
          sheetName: import.meta.env.VITE_GOOGLE_SHEET_NAME,
          lastSync: null,
        });

        window.location.href = '/configuration';
      } catch (error) {
        console.error('Error en el callback de OAuth:', error);
        window.location.href = '/?error=auth_failed';
      }
    };
    handleOAuthCallback();
  }, []);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-bg px-5 text-fg">
      <div role="status" aria-live="polite" className="card flex w-full max-w-sm flex-col items-center gap-4 px-6 py-8 text-center">
        <LogoMark size={44} />
        <Loader2 className="size-6 animate-spin text-fg-3" />
        <div>
          <h1 className="text-[18px] font-semibold">Procesando autenticación…</h1>
          <p className="mt-1 text-[13.5px] text-fg-3">Conectando con Google. Volverás a Ajustes en unos segundos.</p>
        </div>
      </div>
    </div>
  );
}
