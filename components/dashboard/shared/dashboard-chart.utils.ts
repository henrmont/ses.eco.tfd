// tfd/components/dashboard/shared/dashboard-chart.utils.ts
// Utilitários compartilhados pelos gráficos do dashboard

/** Nomes curtos dos meses em português */
const MONTH_NAMES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/** 'YYYY-MM' -> 'Dez/26' */
export function formatMonth(month: string): string {
  const [year, monthNumber] = month.split('-');
  return `${MONTH_NAMES[Number(monthNumber) - 1] ?? monthNumber}/${year.slice(-2)}`;
}

/** 1234 -> '1.234' */
export const numberFormatter = new Intl.NumberFormat('pt-BR');

const percentFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** (70, 100) -> '70,0%' */
export function formatPercentage(value: number, total: number): string {
  if (!total) return '0,0%';
  return `${percentFormatter.format((value / total) * 100)}%`;
}

/** 150000 -> 'R$ 150.000' */
export const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});

/** 150000 -> 'R$ 150 mil' (para eixos e rótulos curtos) */
export const compactCurrencyFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});