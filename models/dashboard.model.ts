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
// DASHBOARD 3 — FLUXO DE SOLICITAÇÕES
// ============================================================================

/**
 * Etapas do fluxo de solicitações, como vêm da API.
 * - total:    todas as solicitações
 * - approved: parecer médico e parecer social favoráveis
 * - open:     sem parecer médico ou sem parecer social favorável
 * - finished: Entrada aprovada / Agendamento e Ação judicial com pagamento válido
 */
export interface RequestsFlow {
  total: number;
  approved: number;
  open: number;
  finished: number;
}

/** Envelope da resposta da API: GET /dashboard/requests-flow */
export interface RequestsFlowResponse {
  data: RequestsFlow;
}

// ============================================================================
// DASHBOARD 4 — PASSAGENS EMITIDAS
// ============================================================================

/** Passagens emitidas em um mês ('YYYY-MM') */
export interface IssuedTravelsByMonthPoint {
  month: string;
  total: number;
}

/** Passagens emitidas por meio de transporte (ex.: 'Aéreo', 'Terrestre') */
export interface IssuedTravelsByTransportation {
  transportation: string;
  total: number;
}

/**
 * Município de destino e quantidade de passagens.
 * city_ibge_code vem da unidade hospitalar da solicitação; o front transcreve
 * o código para o nome do município com o IbgeService.
 */
export interface IssuedTravelsDestination {
  city_ibge_code: string;
  total: number;
}

/** Os três datasets do bloco de passagens emitidas (últimos 12 meses) */
export interface IssuedTravels {
  by_month: IssuedTravelsByMonthPoint[];
  by_transportation: IssuedTravelsByTransportation[];
  top_destinations: IssuedTravelsDestination[];
}

/** Envelope da resposta da API: GET /dashboard/issued-travels */
export interface IssuedTravelsResponse {
  data: IssuedTravels;
}

// ============================================================================
// DASHBOARD 5 — DIÁRIAS: AJUDA DE CUSTO x PRESTAÇÃO DE CONTAS
// ============================================================================

/**
 * Diárias de um mês ('YYYY-MM'), como vêm da API.
 * - cost_assistance_*: ajudas de custo com pagamento válido (mês do pagamento)
 * - accountability_*:  prestações de contas (mês da prestação)
 * - *_dailies: quantidade de diárias; *_value: valor em R$ (amount × valor da diária)
 */
export interface DailyAllowancesPoint {
  month: string;
  cost_assistance_dailies: number;
  cost_assistance_value: number;
  accountability_dailies: number;
  accountability_value: number;
}

/** Envelope da resposta da API: GET /dashboard/daily-allowances */
export interface DailyAllowancesResponse {
  data: DailyAllowancesPoint[];
}

// ============================================================================
// DASHBOARD 6 — PARECERES REALIZADOS
// ============================================================================

/** Pareceres emitidos em um mês ('YYYY-MM'): médicos e sociais */
export interface OpinionsPoint {
  month: string;
  medical: number;
  social: number;
}

/** Envelope da resposta da API: GET /dashboard/opinions */
export interface OpinionsResponse {
  data: OpinionsPoint[];
}

// ============================================================================
// DASHBOARD 7 — ATENDIMENTOS POR ESPECIALIDADE
// ============================================================================

/** Especialidade e quantidade de solicitações (as 10 mais requisitadas, em ordem decrescente) */
export interface SpecialtyItem {
  specialty: string;
  total: number;
}

/** Envelope da resposta da API: GET /dashboard/specialties */
export interface SpecialtiesResponse {
  data: SpecialtyItem[];
}

// ============================================================================
// GALERIA DE DASHBOARDS
// ============================================================================

/**
 * Tipos de dashboard disponíveis na galeria.
 * Cada novo componente de dashboard ganha um tipo aqui.
 */
export type DashboardSlideType =
  | 'overview' // literal-data (cards) + fluxo de solicitações, no mesmo slide
  | 'cost-assistance-vs-accountability'
  | 'issued-travels'
  | 'daily-allowances'
  | 'opinions'
  | 'specialties';

/** Item (slide) da galeria: cada um renderiza um componente de dashboard */
export interface DashboardSlide {
  type: DashboardSlideType;
  /** Não aparece na tela: usado como rótulo de acessibilidade do slide */
  title: string;
}