// tfd/models/dashboard.model.ts

/**
 * Chaves dos indicadores do dashboard "Dados literais".
 * Precisam ser IGUAIS às chaves que o DashboardController do backend devolve.
 */
export type LiteralDataKey =
  | 'open_requests'
  | 'completed_requests'
  | 'issued_tickets'
  | 'cost_assistances'
  | 'accountabilities'
  | 'total_daily_allowances'
  | 'paid_daily_allowances'
  | 'appointments';

/** Formato de exibição do valor */
export type MetricFormat = 'number' | 'currency';

/**
 * Indicador como vem da API (só dados, sem apresentação).
 * - current: valor do mês atual
 * - previous: valor do mês anterior (base da comparação)
 */
export interface LiteralDataMetric {
  key: LiteralDataKey;
  current: number;
  previous: number;
}

/** Envelope da resposta da API: GET /dashboard/literal-data */
export interface LiteralDataResponse {
  data: LiteralDataMetric[];
}

/** Card já pronto para o template */
export interface DashboardCard {
  key: LiteralDataKey;
  title: string;
  value: string;
  icon: string;
  iconColor: string;
  percentage: string | null; // null quando não há base de comparação (mês anterior = 0)
  isUp: boolean;
}

// ============================================================================
// DASHBOARD 2 — AJUDA DE CUSTO x PRESTAÇÃO DE CONTAS
// ============================================================================

/**
 * Totais de um mês, como vêm da API.
 * - month: mês no formato 'YYYY-MM' (ex.: '2026-12')
 * - cost_assistances: ajudas de custo pagas no mês
 * - accountabilities: prestações de contas realizadas no mês
 */
export interface CostAssistanceVsAccountabilityPoint {
  month: string;
  cost_assistances: number;
  accountabilities: number;
}

/** Envelope da resposta da API: GET /dashboard/cost-assistance-vs-accountability */
export interface CostAssistanceVsAccountabilityResponse {
  data: CostAssistanceVsAccountabilityPoint[];
}

// ============================================================================
// GALERIA DE DASHBOARDS
// ============================================================================

/**
 * Tipos de dashboard disponíveis na galeria.
 * Cada novo componente de dashboard ganha um tipo aqui.
 */
export type DashboardSlideType = 'literal-data' | 'cost-assistance-vs-accountability';

/** Item (slide) da galeria: cada um renderiza um componente de dashboard */
export interface DashboardSlide {
  type: DashboardSlideType;
  /** Não aparece na tela: usado como rótulo de acessibilidade do slide */
  title: string;
}