export enum CampaignStatus {
  ACTIVE = 'ACTIVE',
  PAUSED = 'PAUSED',
  ERROR = 'ERROR',
  REJECTED = 'REJECTED',
  LEARNING_LIMITED = 'LEARNING_LIMITED',
  PAYMENT_ISSUE = 'PAYMENT_ISSUE', // Novo status específico
  UNKNOWN = 'UNKNOWN'
}

export interface AdSet {
  id: string;
  accountName: string; // Mapped from EL prefix
  name: string; // Ad Set Name (Nome do Conjunto)
  status: CampaignStatus;
  errorMessage?: string; // Motivo da reprovação/erro (ad_review_feedback)
  thumbnailUrl?: string; // Nova prévia do criativo (ad_creative_thumbnail_url)
  adBody?: string; // Texto principal do anúncio (contexto para rejeição)
  adTitle?: string; // Título do anúncio (contexto para rejeição)
  
  // Novos Campos de Diagnóstico de Conta
  accountStatus?: number; // 1=Ativo, 2=Desativado, 3=Falta Pagamento
  budget?: number; // Orçamento configurado

  impressions: number;
  reach: number;
  frequency: number; // Nova métrica
  cpm: number;      // Nova métrica
  ctr: number;      // Nova métrica
  cpc: number;      // Nova métrica
  clicks: number;
  engagement: number; // Engajamento com a publicação
  conversations: number; // Mensagens iniciadas
  spend: number; // In BRL
  lastUpdated: string;
}

export interface RawDailyData {
  date: string; // ISO Date string YYYY-MM-DD
  accountName: string;
  spend: number;
  conversations: number;
}

export interface DailyPerformance {
  day: number;
  current: number;
  previous: number;
  dateLabel: string;
}

export interface DashboardData {
  adSets: AdSet[];
  rawDailyData: RawDailyData[];
}

export interface AnalysisResult {
  summary: string;
  alerts: string[];
  recommendations: string[];
}

// Ordem fixa de exibição solicitada
export const UNIT_DISPLAY_ORDER = [
  "Araripina / PE",
  "Serra Talhada / PE",
  "Garanhuns / PE",
  "Cajazeiras / PB",
  "Vitória / PE",
  "Livramento / RS",
  "Muriaé / MG",
  "Vilhena / RO",
  "Corumbá / MS",
  "Fortaleza / CE",
  "Macaé Plaza / RJ",
  "Macaé Centro / RJ"
];

export const ESPACOLASER_UNITS: Record<string, string> = {
  "EL-ARA": "Araripina / PE",
  "EL-ST": "Serra Talhada / PE",
  "EL-GUS": "Garanhuns / PE",
  "EL-CZ": "Cajazeiras / PB",
  "EL-VSA": "Vitória / PE",
  "EL-LIV": "Livramento / RS",
  "EL-MUR": "Muriaé / MG",
  "EL-VIL": "Vilhena / RO",
  "EL-COR": "Corumbá / MS",
  "EL-FOR": "Fortaleza / CE",
  "EL-MACS": "Macaé Plaza / RJ",
  "EL-MACE": "Macaé Centro / RJ"
};

export const UNIT_BUDGETS: Record<string, number> = {
  "Araripina / PE": 800,
  "Serra Talhada / PE": 1000,
  "Garanhuns / PE": 800,
  "Cajazeiras / PB": 800,
  "Vitória / PE": 1000,
  "Livramento / RS": 800,
  "Muriaé / MG": 800,
  "Vilhena / RO": 800,
  "Corumbá / MS": 1200,
  "Fortaleza / CE": 800,
  "Macaé Plaza / RJ": 800,
  "Macaé Centro / RJ": 800
};

export const getUnitFromCampaignName = (name: string): string => {
  const upperName = name.toUpperCase();
  for (const [prefix, unitName] of Object.entries(ESPACOLASER_UNITS)) {
    const normalizedPrefix = prefix.replace(/\s/g, ''); // Remove espaços para comparação (EL-ARA vira ELARA)
    const normalizedName = upperName.replace(/\s/g, '');
    if (normalizedName.includes(normalizedPrefix)) {
      return unitName;
    }
  }
  return 'Outras / Indefinido';
};