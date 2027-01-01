// "2 años y 3 meses", "8 meses"...
export function formatMonths(months: number): string {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const y = years > 0 ? `${years} año${years > 1 ? 's' : ''}` : '';
  const m = rest > 0 ? `${rest} mes${rest > 1 ? 'es' : ''}` : '';
  return [y, m].filter(Boolean).join(' y ') || 'Menos de 1 mes';
}

// Tipo con la coma decimal española: 2,5 %
export const formatRate = (rate: number) => `${rate.toLocaleString('es-ES', { maximumFractionDigits: 2 })} %`;
