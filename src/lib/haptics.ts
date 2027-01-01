// Vibración breve al confirmar acciones (Android; en iOS Safari no hace nada)
export function tap(ms = 8) {
  try {
    if ('vibrate' in navigator) navigator.vibrate(ms);
  } catch {
    // sin soporte
  }
}
