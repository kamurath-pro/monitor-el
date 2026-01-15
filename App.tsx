import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, AreaChart, Area
} from 'recharts';
import { 
  LayoutDashboard, RefreshCw, AlertTriangle, 
  DollarSign, MousePointer2, Eye, Activity, Sparkles, Filter, Store, MessageCircle, Users, Calendar, ThumbsUp, CheckCircle2, XCircle, AlertCircle, Settings2, ChevronDown, Image as ImageIcon, ArrowRight, X, ZoomIn, Lightbulb, Wallet
} from 'lucide-react';

import { AdSet, CampaignStatus, AnalysisResult, ESPACOLASER_UNITS, UNIT_BUDGETS, DailyPerformance, RawDailyData, UNIT_DISPLAY_ORDER } from './types';
import { analyzeCampaigns } from './services/geminiService';
import { fetchCampaignsFromSheet } from './services/sheetService';
import { StatusBadge } from './components/StatusBadge';
import { StatCard } from './components/StatCard';
import { UnitCard } from './components/UnitCard';
import { InvestmentCard } from './components/InvestmentCard';

// Column Configuration
type ColumnKey = 'image' | 'status' | 'budget' | 'impressions' | 'reach' | 'clicks' | 'ctr' | 'cpc' | 'cpm' | 'frequency' | 'engagement' | 'conversations' | 'spend';

const COLUMN_LABELS: Record<ColumnKey, string> = {
  image: 'Criativo',
  status: 'Status',
  budget: 'Orçamento',
  impressions: 'Impr.',
  reach: 'Alcance',
  clicks: 'Cliques',
  ctr: 'CTR (%)',
  cpc: 'CPC',
  cpm: 'CPM',
  frequency: 'Freq.',
  engagement: 'Engaj.',
  conversations: 'Msgs',
  spend: 'Gasto'
};

const SUGGESTED_QUESTIONS = [
  "Como posso pagar menos por mensagem?",
  "Meus anúncios estão chamativos?",
  "Onde devo investir mais dinheiro hoje?",
  "Tem alguma unidade com desempenho ruim?"
];

export default function App() {
  const [campaigns, setCampaigns] = useState<AdSet[]>([]);
  const [rawDailyData, setRawDailyData] = useState<RawDailyData[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [selectedUnit, setSelectedUnit] = useState<string | null>(null);
  
  // Modal State
  const [selectedProblem, setSelectedProblem] = useState<AdSet | null>(null);
  const [chartMetric, setChartMetric] = useState<'spend' | 'conversations'>('spend');

  // Column Visibility State
  const [showColumnSelector, setShowColumnSelector] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Time Filter State (Automatic detection)
  const [targetDate, setTargetDate] = useState<Date>(new Date());

  const [visibleColumns, setVisibleColumns] = useState<Record<ColumnKey, boolean>>(() => {
    try {
      const saved = localStorage.getItem('adsMonitor_columns_v5');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return {
      image: true, status: true, budget: true, impressions: false, reach: true, clicks: false,
      ctr: true, cpc: false, cpm: false, frequency: true, engagement: false,
      conversations: true, spend: true
    };
  });

  useEffect(() => {
    localStorage.setItem('adsMonitor_columns_v5', JSON.stringify(visibleColumns));
  }, [visibleColumns]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowColumnSelector(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleColumn = (key: ColumnKey) => {
    setVisibleColumns(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const loadData = async () => {
    setLoading(true);
    const data = await fetchCampaignsFromSheet();
    setCampaigns(data.adSets);
    setRawDailyData(data.rawDailyData);
    
    // Auto-detect latest available date in data to prevent "Zero Data" view
    if (data.rawDailyData.length > 0) {
        // Find max date
        const dates = data.rawDailyData.map(d => new Date(d.date).getTime());
        const maxDate = new Date(Math.max(...dates));
        if (!isNaN(maxDate.getTime())) {
            setTargetDate(maxDate);
        }
    }

    setLastUpdated(new Date().toLocaleTimeString('pt-BR'));
    setLoading(false);
  };

  // Initial load and auto-refresh
  useEffect(() => {
    loadData();
    // Auto refresh every 30 minutes (1800000 ms)
    const interval = setInterval(() => {
        loadData();
    }, 1800000);
    return () => clearInterval(interval);
  }, []);

  // Organize by Unit - STRICT FILTERING for 12 units only
  const campaignsByUnit = useMemo(() => {
    const groups: Record<string, AdSet[]> = {};
    const VALID_UNITS = Object.values(ESPACOLASER_UNITS);
    
    VALID_UNITS.forEach(u => groups[u] = []);

    campaigns.forEach(c => {
      // Only add if the accountName matches one of the 12 valid units
      if (VALID_UNITS.includes(c.accountName)) {
        if (!groups[c.accountName]) groups[c.accountName] = [];
        groups[c.accountName].push(c);
      }
    });

    return groups;
  }, [campaigns]);

  // Derived Statistics (Filtered)
  const filteredCampaigns = useMemo(() => {
    let result = campaigns;
    
    // Strict Unit Filter (Global) - Only show campaigns from the 12 valid units
    const VALID_UNITS = Object.values(ESPACOLASER_UNITS);
    result = result.filter(c => VALID_UNITS.includes(c.accountName));

    if (selectedUnit) result = result.filter(c => c.accountName === selectedUnit);
    if (filterStatus !== 'ALL') result = result.filter(c => c.status === filterStatus);
    return result;
  }, [campaigns, filterStatus, selectedUnit]);

  // Problematic Campaigns for Diagnosis
  const problematicCampaigns = useMemo(() => {
    let scope = campaigns;
    const VALID_UNITS = Object.values(ESPACOLASER_UNITS);
    scope = scope.filter(c => VALID_UNITS.includes(c.accountName));

    if (selectedUnit) scope = scope.filter(c => c.accountName === selectedUnit);
    
    return scope.filter(c => 
      c.status === CampaignStatus.REJECTED || 
      c.status === CampaignStatus.ERROR ||
      c.status === CampaignStatus.PAYMENT_ISSUE
    );
  }, [campaigns, selectedUnit]);

  const viewStats = useMemo(() => {
    // 1. Calculate Spend from filtered campaigns
    const stats = filteredCampaigns.reduce((acc, curr) => {
      acc.spend += curr.spend;
      acc.impressions += curr.impressions;
      acc.clicks += curr.clicks;
      acc.reach += curr.reach;
      acc.engagement += curr.engagement;
      acc.conversations += curr.conversations;
      return acc;
    }, { spend: 0, impressions: 0, clicks: 0, reach: 0, engagement: 0, conversations: 0 });

    // 2. Calculate Total Budget Target
    let totalBudget = 0;
    if (selectedUnit) {
        // If specific unit selected, use its budget
        totalBudget = UNIT_BUDGETS[selectedUnit] || 0;
    } else {
        // If ALL selected, sum budgets of ALL valid units
        totalBudget = Object.values(UNIT_BUDGETS).reduce((acc, val) => acc + val, 0);
    }

    return { ...stats, totalBudget };
  }, [filteredCampaigns, selectedUnit]);

  const systemHealth = useMemo(() => {
    let errorCount = 0;
    let rejectedCount = 0;
    let paymentCount = 0;

    // Use filteredCampaigns base (only valid units)
    filteredCampaigns.forEach(c => {
        if (c.status === CampaignStatus.ERROR) errorCount++;
        if (c.status === CampaignStatus.PAYMENT_ISSUE) paymentCount++;
        if (c.status === CampaignStatus.REJECTED) rejectedCount++;
    });

    let status: 'OK' | 'WARNING' | 'CRITICAL' = 'OK';
    let message = 'Sistema Operacional';
    
    if (paymentCount > 0) {
        status = 'CRITICAL';
        message = `${paymentCount} Erro(s) de Pagamento`;
    } else if (errorCount > 0) {
        status = 'CRITICAL';
        message = `${errorCount} Conta(s) com Erro`;
    } else if (rejectedCount > 0) {
        status = 'WARNING';
        message = `${rejectedCount} Alerta(s)`;
    }

    return { status, message, errorCount, rejectedCount, paymentCount };
  }, [filteredCampaigns]);

  const chartData = useMemo(() => {
    if (rawDailyData.length === 0) return [];

    const currentMonth = targetDate.getUTCMonth();
    const currentYear = targetDate.getUTCFullYear();
    const currentDayOfMonth = targetDate.getUTCDate();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

    const dailyMap = new Map<number, number>();

    for (let d = 1; d <= daysInMonth; d++) {
      dailyMap.set(d, 0);
    }

    rawDailyData.forEach(row => {
      // Validate Unit Filter
      const VALID_UNITS = Object.values(ESPACOLASER_UNITS);
      if (!VALID_UNITS.includes(row.accountName)) return;

      if (selectedUnit && row.accountName !== selectedUnit) return;

      const d = new Date(row.date); 
      // Fix timezone offset issues roughly by using UTC methods for consistency
      const day = d.getUTCDate();
      const month = d.getUTCMonth();
      const year = d.getUTCFullYear();
      
      const val = chartMetric === 'spend' ? row.spend : row.conversations;

      if (year === currentYear && month === currentMonth) {
         if (dailyMap.has(day)) {
            dailyMap.set(day, dailyMap.get(day)! + val);
         }
      }
    });

    const result: { day: number; current: number; dateLabel: string }[] = [];
    for (let d = 1; d <= daysInMonth; d++) {
       const val = dailyMap.get(d)!;
       result.push({
         day: d,
         dateLabel: `${d}/${currentMonth + 1}`,
         current: d > currentDayOfMonth ? 0 : val
       });
    }

    return result;
  }, [rawDailyData, selectedUnit, chartMetric, targetDate]);

  const handleAnalyze = async (customPrompt?: string) => {
    setIsAnalyzing(true);
    const campaignsToAnalyze = filteredCampaigns
      .sort((a, b) => b.spend - a.spend)
      .slice(0, 50);
      
    const result = await analyzeCampaigns(campaignsToAnalyze, customPrompt);
    setAnalysis(result);
    setIsAnalyzing(false);
  };

  const formatCurrency = (val: number) => 
    new Intl.NumberFormat('pt-BR', { 
      style: 'currency', 
      currency: 'BRL',
      notation: val > 9999 ? "compact" : "standard",
      maximumFractionDigits: 0
    }).format(val);

  const formatNumber = (val: number) => 
    new Intl.NumberFormat('pt-BR', {
        notation: val > 9999 ? "compact" : "standard",
        maximumFractionDigits: 1
    }).format(val);

  const formatPercent = (val: number) => 
    new Intl.NumberFormat('pt-BR', { 
      style: 'percent', 
      maximumFractionDigits: 0
    }).format(val / 100);

  const currentMonthName = targetDate.toLocaleString('pt-BR', { month: 'long' });

  // System Status Styles
  let systemStatusColor = "text-emerald-400";
  let SystemIcon = CheckCircle2;
  let statusBg = "bg-emerald-900/20";
  let cardBorder = "border-slate-800";
  let subText = "Nenhum problema detectado";

  if (systemHealth.status === 'CRITICAL') {
      systemStatusColor = "text-red-400";
      SystemIcon = XCircle;
      statusBg = "bg-red-900/20";
      cardBorder = "border-red-900/50 bg-red-950/10";
      subText = "Ação imediata necessária";
  } else if (systemHealth.status === 'WARNING') {
      systemStatusColor = "text-amber-400";
      SystemIcon = AlertTriangle;
      statusBg = "bg-amber-900/20";
      cardBorder = "border-amber-900/50 bg-amber-950/10";
      subText = "Verifique os alertas";
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 font-sans selection:bg-blue-500/30 pb-12">
      {/* Modal Detail View */}
      {selectedProblem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-950">
               <h2 className="text-lg font-bold text-white flex items-center gap-2">
                 <AlertTriangle className="w-5 h-5 text-red-500" />
                 Detalhes do Problema
               </h2>
               <button 
                onClick={() => setSelectedProblem(null)}
                className="p-1 rounded-full hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
               >
                 <X className="w-6 h-6" />
               </button>
            </div>
            <div className="flex flex-col md:flex-row h-full overflow-hidden">
                <div className="w-full md:w-1/2 bg-black flex items-center justify-center p-6 border-b md:border-b-0 md:border-r border-slate-800 relative">
                   {selectedProblem.thumbnailUrl ? (
                      <img 
                        src={selectedProblem.thumbnailUrl} 
                        className="max-h-[50vh] max-w-full rounded-lg shadow-lg border border-slate-800"
                        alt="Criativo com problema"
                      />
                   ) : (
                      <div className="text-slate-600 flex flex-col items-center gap-2">
                        <ImageIcon className="w-12 h-12 opacity-50" />
                        <span>Sem prévia disponível</span>
                      </div>
                   )}
                </div>
                <div className="w-full md:w-1/2 p-6 overflow-y-auto bg-slate-900">
                   <div className="space-y-6">
                      <div className="bg-red-950/30 border border-red-900/50 rounded-lg p-4">
                         <span className="text-xs font-bold text-red-500 uppercase tracking-wide mb-1 block">Motivo</span>
                         <p className="text-red-100 font-medium text-lg leading-snug">
                            {selectedProblem.errorMessage || "Erro genérico não especificado."}
                         </p>
                      </div>
                      <div className="space-y-4">
                         <div>
                            <span className="text-xs font-bold text-slate-500 uppercase tracking-wide block mb-1">Campanha / Conjunto</span>
                            <p className="text-slate-200 text-sm">{selectedProblem.name}</p>
                            <span className="text-xs text-slate-500 mt-1 block">{selectedProblem.accountName}</span>
                         </div>
                         {selectedProblem.adBody && (
                           <div>
                              <span className="text-xs font-bold text-slate-500 uppercase tracking-wide block mb-1">Texto Principal</span>
                              <div className="bg-slate-950/50 p-3 rounded border border-slate-800 max-h-40 overflow-y-auto custom-scrollbar">
                                <p className="text-slate-300 text-sm whitespace-pre-wrap">{selectedProblem.adBody}</p>
                              </div>
                           </div>
                         )}
                      </div>
                   </div>
                </div>
            </div>
          </div>
        </div>
      )}

      {/* Navbar */}
      <header className="border-b border-slate-800 bg-slate-950 sticky top-0 z-30 backdrop-blur-md bg-opacity-90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-sky-600 rounded-lg shadow-lg shadow-sky-600/20">
                <Store className="w-5 h-5 text-white" />
              </div>
              <div className="flex flex-col">
                <span className="text-xl font-bold bg-gradient-to-r from-white to-sky-200 bg-clip-text text-transparent">
                  Espaçolaser
                </span>
                <span className="text-[10px] text-slate-400 tracking-wider uppercase">Ads Monitor • {currentMonthName}</span>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <span className="hidden sm:inline-block text-xs text-slate-500">
                Atualizado às {lastUpdated}
              </span>
              <button 
                onClick={loadData}
                disabled={loading}
                className={`p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-full transition-colors ${loading ? 'animate-spin' : ''}`}
              >
                <RefreshCw className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        
        {/* KPI Section */}
        <section className="grid grid-cols-2 lg:grid-cols-6 gap-3 sm:gap-4">
          
           {/* 1. Status do Sistema (2 colunas) */}
           <div 
            onClick={() => {
                if (systemHealth.paymentCount > 0) setFilterStatus(CampaignStatus.PAYMENT_ISSUE);
                else if (systemHealth.errorCount > 0) setFilterStatus(CampaignStatus.ERROR);
                else if (systemHealth.rejectedCount > 0) setFilterStatus(CampaignStatus.REJECTED);
            }}
            className={`col-span-2 bg-slate-900 border rounded-xl p-6 shadow-sm transition-all duration-300 ${cardBorder} ${(systemHealth.errorCount > 0 || systemHealth.rejectedCount > 0 || systemHealth.paymentCount > 0) ? 'cursor-pointer hover:scale-[1.02]' : ''}`}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-medium text-slate-400">Status do Sistema</h3>
              <div className={`p-2 rounded-lg ${statusBg} ${systemStatusColor}`}>
                <SystemIcon className="w-5 h-5" />
              </div>
            </div>
            <div>
              <p className={`text-xl sm:text-2xl font-bold ${systemStatusColor} line-clamp-1`} title={systemHealth.message}>
                {systemHealth.message}
              </p>
              <div className="flex items-center justify-between">
                <p className="text-xs mt-1 text-slate-500">{subText}</p>
                {(systemHealth.errorCount > 0 || systemHealth.rejectedCount > 0 || systemHealth.paymentCount > 0) && (
                    <span className="text-[10px] text-slate-400 flex items-center gap-1 bg-slate-950/50 px-2 py-0.5 rounded-full border border-slate-800">
                        Filtrar <ArrowRight className="w-3 h-3" />
                    </span>
                )}
              </div>
            </div>
          </div>

          {/* 2. Valor Gasto (NOVO CARD DE INVESTIMENTO) */}
          <div className="col-span-1">
             <InvestmentCard spend={viewStats.spend} budget={viewStats.totalBudget} />
          </div>
          
          {/* 3. Mensagens */}
          <StatCard title="Msgs Iniciadas" value={formatNumber(viewStats.conversations)} icon={MessageCircle} color="text-purple-400" />
          
          {/* 4. Alcance */}
          <StatCard title="Alcance" value={formatNumber(viewStats.reach)} icon={Users} color="text-blue-400" />

          {/* 5. Engajamento */}
          <StatCard title="Engajamento" value={formatNumber(viewStats.engagement)} icon={ThumbsUp} color="text-amber-400" />
          
        </section>

        {/* Units Grid - ORDENADO CONFORME SOLICITADO (UNIT_DISPLAY_ORDER) */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-white flex items-center gap-2">
              <LayoutDashboard className="w-5 h-5 text-slate-400" />
              Visão Geral das Unidades
            </h3>
            {selectedUnit && (
              <button onClick={() => setSelectedUnit(null)} className="text-xs text-blue-400 hover:text-blue-300 underline">
                Ver todas
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
            {Object.entries(campaignsByUnit)
              .sort((a, b) => {
                 const indexA = UNIT_DISPLAY_ORDER.indexOf(a[0]);
                 const indexB = UNIT_DISPLAY_ORDER.indexOf(b[0]);
                 // Se não estiver na lista, joga pro final
                 if (indexA === -1) return 1;
                 if (indexB === -1) return -1;
                 return indexA - indexB;
              })
              .map(([unitName, unitCampaigns]) => (
              <UnitCard 
                key={unitName}
                name={unitName}
                campaigns={unitCampaigns}
                isSelected={selectedUnit === unitName}
                onClick={() => setSelectedUnit(selectedUnit === unitName ? null : unitName)}
              />
            ))}
          </div>
        </section>

        {/* DIAGNOSIS PANEL */}
        {problematicCampaigns.length > 0 && (
          <section className="bg-red-950/10 border border-red-900/40 rounded-xl p-6 animate-in fade-in slide-in-from-top-4 duration-500">
            <div className="flex items-center gap-3 mb-4">
                <div className="p-2 bg-red-900/20 rounded-lg">
                    <AlertTriangle className="w-5 h-5 text-red-500" />
                </div>
                <div>
                    <h3 className="text-lg font-bold text-red-100">Diagnóstico de Alertas</h3>
                    <p className="text-sm text-red-300/70">
                        {problematicCampaigns.length} problema(s) requer(em) atenção.
                    </p>
                </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {problematicCampaigns.map(adSet => (
                    <div 
                        key={adSet.id} 
                        className="bg-slate-950/60 border border-red-900/30 rounded-lg p-3 flex flex-col gap-2 hover:border-red-500/50 transition-colors group cursor-pointer"
                        onClick={() => setSelectedProblem(adSet)}
                    >
                        <div className="flex justify-between items-start">
                            <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold bg-slate-900 px-1.5 py-0.5 rounded">
                                {adSet.accountName.split('/')[0]}
                            </span>
                            <StatusBadge status={adSet.status} />
                        </div>
                        <div className="flex gap-3 mt-1">
                            {adSet.thumbnailUrl && (
                                <img src={adSet.thumbnailUrl} className="w-12 h-12 rounded object-cover border border-slate-800" />
                            )}
                            <div>
                                <div className="font-medium text-slate-200 text-sm line-clamp-1" title={adSet.name}>{adSet.name}</div>
                                {adSet.errorMessage ? (
                                    <div className="text-[11px] text-red-400 line-clamp-2 mt-0.5 font-medium leading-snug">{adSet.errorMessage}</div>
                                ) : (
                                    <div className="text-[10px] text-slate-500 italic mt-0.5">Clique para ver detalhes</div>
                                )}
                            </div>
                        </div>
                    </div>
                ))}
            </div>
          </section>
        )}

        {/* Main Content: Charts & Details */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Performance Chart Section */}
          <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
               <div>
                  <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-slate-400" />
                    Desempenho {selectedUnit ? `- ${selectedUnit.split('/')[0]}` : 'Geral'}
                  </h3>
                  <div className="flex items-center gap-4 text-xs mt-2">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full bg-sky-500"></span>
                        <span className="text-slate-300 capitalize">{currentMonthName}</span>
                      </div>
                  </div>
               </div>
               <div className="flex bg-slate-950 p-1 rounded-lg border border-slate-800">
                  <button onClick={() => setChartMetric('spend')} className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${chartMetric === 'spend' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-300'}`}>Investimento</button>
                  <button onClick={() => setChartMetric('conversations')} className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${chartMetric === 'conversations' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-300'}`}>Mensagens</button>
               </div>
            </div>
            
            {/* Chart Wrapper Fixed with absolute positioning to prevent width calculation errors */}
            <div className="w-full h-[300px] relative">
              <div className="absolute inset-0">
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <defs>
                        <linearGradient id="colorCurrent" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0}/>
                        </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                    <XAxis dataKey="day" stroke="#94a3b8" fontSize={10} tickLine={false} axisLine={false} tickFormatter={(val) => `Dia ${val}`}/>
                    <YAxis stroke="#94a3b8" fontSize={10} tickFormatter={(val) => chartMetric === 'spend' ? `R$${val > 999 ? (val/1000).toFixed(0) + 'k' : val}` : val.toString()} tickLine={false} axisLine={false} width={60} />
                    <Tooltip 
                        contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: '8px' }}
                        itemStyle={{ color: '#e2e8f0' }}
                        formatter={(value: number, name: string) => {
                        return [
                            chartMetric === 'spend' ? formatCurrency(value) : formatNumber(value), 
                            currentMonthName
                        ];
                        }}
                        labelFormatter={(label) => `Dia ${label}`}
                    />
                    <Area type="monotone" dataKey="current" stroke="#0ea5e9" fillOpacity={1} fill="url(#colorCurrent)" strokeWidth={2} name="current"/>
                    </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* AI Analysis */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm flex flex-col relative overflow-hidden h-[400px]">
             <div className="absolute top-0 right-0 w-32 h-32 bg-sky-600/10 blur-3xl rounded-full pointer-events-none"></div>

            <div className="flex items-center justify-between mb-4 z-10">
              <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-sky-400" />
                IA Insights
              </h3>
              {!analysis && (
                <button 
                  onClick={() => handleAnalyze()}
                  disabled={isAnalyzing || filteredCampaigns.length === 0}
                  className="text-xs bg-sky-600 hover:bg-sky-500 text-white px-3 py-1.5 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isAnalyzing ? 'Processando...' : 'Analisar'}
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar z-10">
              {analysis ? (
                <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
                  <div className="p-3 bg-slate-800/50 rounded-lg border border-slate-700/50">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Resumo</h4>
                    <p className="text-sm text-slate-300 leading-relaxed">{analysis.summary}</p>
                  </div>

                  {analysis.alerts.length > 0 && (
                     <div className="space-y-2">
                      <h4 className="text-xs font-bold text-red-400 uppercase tracking-wider">Atenção</h4>
                      <ul className="space-y-2">
                        {analysis.alerts.map((alert, i) => (
                          <li key={i} className="flex gap-2 text-sm text-slate-300 bg-red-950/30 p-2 rounded border border-red-900/30">
                            <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                            {alert}
                          </li>
                        ))}
                      </ul>
                     </div>
                  )}

                  {analysis.recommendations.length > 0 && (
                     <div className="space-y-2">
                      <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-wider">Dicas</h4>
                      <ul className="space-y-2">
                        {analysis.recommendations.map((rec, i) => (
                          <li key={i} className="text-sm text-slate-300 pl-3 border-l-2 border-emerald-500/30">
                            {rec}
                          </li>
                        ))}
                      </ul>
                     </div>
                  )}
                  
                  <button 
                    onClick={() => setAnalysis(null)}
                    className="w-full text-center text-xs text-slate-500 hover:text-slate-300 mt-4 underline decoration-slate-700"
                  >
                    Nova análise
                  </button>
                </div>
              ) : (
                <div className="h-full flex flex-col">
                    <div className="flex-1 flex flex-col items-center justify-center text-center text-slate-500 space-y-3">
                        <div className="w-12 h-12 bg-slate-800 rounded-full flex items-center justify-center">
                            <Sparkles className="w-6 h-6 text-slate-600" />
                        </div>
                        <p className="text-sm max-w-[200px]">
                            {filteredCampaigns.length > 0 
                            ? "Analise o desempenho para identificar oportunidades." 
                            : "Sem dados para analisar."}
                        </p>
                    </div>
                    {filteredCampaigns.length > 0 && !isAnalyzing && (
                        <div className="mt-4 pt-4 border-t border-slate-800">
                             <span className="text-xs font-semibold text-slate-500 uppercase mb-2 block">Sugestões de Pergunta</span>
                             <div className="flex flex-wrap gap-2">
                                {SUGGESTED_QUESTIONS.map((q, i) => (
                                    <button 
                                        key={i}
                                        onClick={() => handleAnalyze(q)}
                                        className="text-[10px] bg-slate-800 hover:bg-slate-700 text-sky-200 border border-slate-700 px-2 py-1 rounded transition-colors flex items-center gap-1"
                                    >
                                        <Lightbulb className="w-3 h-3" />
                                        {q}
                                    </button>
                                ))}
                             </div>
                        </div>
                    )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Detailed Table */}
        <section className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-sm">
          <div className="p-4 sm:p-6 border-b border-slate-800 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            <h3 className="text-lg font-semibold text-white">
              Conjuntos de Anúncios {selectedUnit ? `em ${selectedUnit.split('/')[0]}` : ''}
            </h3>
            
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 w-full lg:w-auto">
              <div className="relative w-full sm:w-auto" ref={dropdownRef}>
                <button 
                  onClick={() => setShowColumnSelector(!showColumnSelector)}
                  className="flex items-center justify-between w-full sm:w-auto gap-2 px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-lg text-sm text-slate-300 hover:text-white transition-colors"
                >
                  <div className="flex items-center gap-2"><Settings2 className="w-4 h-4" /><span>Colunas</span></div>
                  <ChevronDown className="w-4 h-4" />
                </button>
                {showColumnSelector && (
                  <div className="absolute right-0 mt-2 w-48 bg-slate-900 border border-slate-700 rounded-lg shadow-xl z-50 p-2">
                    <div className="text-xs font-semibold text-slate-500 uppercase px-2 py-1 mb-1">Métricas Visíveis</div>
                    <div className="space-y-1">
                      {(Object.keys(COLUMN_LABELS) as ColumnKey[]).map((key) => (
                        <label key={key} className="flex items-center gap-2 px-2 py-1.5 hover:bg-slate-800 rounded cursor-pointer">
                          <input type="checkbox" checked={visibleColumns[key]} onChange={() => toggleColumn(key)} className="w-4 h-4 rounded border-slate-600 text-sky-600 focus:ring-sky-600 bg-slate-800"/>
                          <span className="text-sm text-slate-300">{COLUMN_LABELS[key]}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto bg-slate-950 border border-slate-700 rounded-lg px-3 py-2.5">
                <Filter className="w-4 h-4 text-slate-500" />
                <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="w-full sm:w-auto bg-slate-950 border border-slate-700 text-slate-300 text-sm rounded-lg focus:ring-sky-500 focus:border-sky-500 block p-2.5 outline-none">
                  <option value="ALL">Todos os Status</option>
                  <option value={CampaignStatus.ACTIVE}>Ativos</option>
                  <option value={CampaignStatus.PAUSED}>Pausados</option>
                  <option value={CampaignStatus.ERROR}>Erros</option>
                  <option value={CampaignStatus.REJECTED}>Rejeitados</option>
                  <option value={CampaignStatus.PAYMENT_ISSUE}>Problema Pagamento</option>
                  <option value={CampaignStatus.LEARNING_LIMITED}>Aprendizado Limitado</option>
                </select>
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left text-slate-400">
              <thead className="text-xs text-slate-500 uppercase bg-slate-950/50">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium min-w-[200px]">Conjunto</th>
                  {visibleColumns.image && <th scope="col" className="px-4 py-3 font-medium text-center">Criativo</th>}
                  {visibleColumns.status && <th scope="col" className="px-4 py-3 font-medium">Status</th>}
                  {visibleColumns.budget && <th scope="col" className="px-4 py-3 font-medium text-right text-emerald-400">Verba</th>}
                  {visibleColumns.impressions && <th scope="col" className="px-4 py-3 font-medium text-right">Impr.</th>}
                  {visibleColumns.reach && <th scope="col" className="px-4 py-3 font-medium text-right">Alcance</th>}
                  {visibleColumns.ctr && <th scope="col" className="px-4 py-3 font-medium text-right text-sky-400">CTR</th>}
                  {visibleColumns.cpc && <th scope="col" className="px-4 py-3 font-medium text-right text-sky-400">CPC</th>}
                  {visibleColumns.cpm && <th scope="col" className="px-4 py-3 font-medium text-right text-sky-400">CPM</th>}
                  {visibleColumns.frequency && <th scope="col" className="px-4 py-3 font-medium text-right text-sky-400">Freq.</th>}
                  {visibleColumns.clicks && <th scope="col" className="px-4 py-3 font-medium text-right">Cliques</th>}
                  {visibleColumns.engagement && <th scope="col" className="px-4 py-3 font-medium text-right">Engaj.</th>}
                  {visibleColumns.conversations && <th scope="col" className="px-4 py-3 font-medium text-right">Msgs</th>}
                  {visibleColumns.spend && <th scope="col" className="px-4 py-3 font-medium text-right">Gasto</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {filteredCampaigns.map((adSet) => (
                  <tr key={adSet.id} className="hover:bg-slate-800/50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-200 line-clamp-1" title={adSet.name}>{adSet.name}</div>
                      <div className="flex items-center gap-2 mt-1">
                         <span className="text-[10px] bg-slate-800 px-1.5 py-0.5 rounded text-slate-400">{adSet.accountName.split('/')[0]}</span>
                         {!visibleColumns.status && <div className="opacity-70 scale-90 origin-left"><StatusBadge status={adSet.status} /></div>}
                      </div>
                    </td>
                    {visibleColumns.image && (
                      <td className="px-4 py-3 text-center">
                        {adSet.thumbnailUrl ? (
                           <div className="relative group flex justify-center">
                               <img src={adSet.thumbnailUrl} alt="Criativo" className="w-10 h-10 object-cover rounded-md border border-slate-700 bg-slate-800 cursor-pointer" onClick={() => setSelectedProblem(adSet)} loading="lazy"/>
                           </div>
                        ) : (
                          <div className="flex justify-center"><div className="w-10 h-10 bg-slate-800/50 rounded-md flex items-center justify-center border border-slate-800 text-slate-600"><ImageIcon className="w-4 h-4 opacity-50" /></div></div>
                        )}
                      </td>
                    )}
                    {visibleColumns.status && (
                      <td className="px-4 py-3">
                        <StatusBadge status={adSet.status} />
                        {adSet.errorMessage && (
                          <div className="mt-1 flex items-start gap-1 text-[10px] text-red-400/90 leading-tight max-w-[150px]">
                             <AlertCircle className="w-3 h-3 shrink-0 mt-[1px]" />
                             <span>{adSet.errorMessage}</span>
                          </div>
                        )}
                      </td>
                    )}
                    {visibleColumns.budget && (
                        <td className="px-4 py-3 text-right text-emerald-400/80 font-mono text-xs">
                            {adSet.budget ? formatCurrency(adSet.budget) : '-'}
                        </td>
                    )}
                    {visibleColumns.impressions && <td className="px-4 py-3 text-right">{formatNumber(adSet.impressions)}</td>}
                    {visibleColumns.reach && <td className="px-4 py-3 text-right">{formatNumber(adSet.reach)}</td>}
                    {visibleColumns.ctr && <td className="px-4 py-3 text-right text-sky-300">{formatPercent(adSet.ctr)}</td>}
                    {visibleColumns.cpc && <td className="px-4 py-3 text-right text-sky-300">{formatCurrency(adSet.cpc)}</td>}
                    {visibleColumns.cpm && <td className="px-4 py-3 text-right text-sky-300">{formatCurrency(adSet.cpm)}</td>}
                    {visibleColumns.frequency && <td className="px-4 py-3 text-right text-sky-300">{adSet.frequency.toFixed(2)}</td>}
                    {visibleColumns.clicks && <td className="px-4 py-3 text-right">{formatNumber(adSet.clicks)}</td>}
                    {visibleColumns.engagement && <td className="px-4 py-3 text-right">{formatNumber(adSet.engagement)}</td>}
                    {visibleColumns.conversations && (
                      <td className="px-4 py-3 text-right">
                        <span className={`px-2 py-0.5 rounded ${adSet.conversations > 0 ? 'bg-emerald-500/10 text-emerald-400' : 'text-slate-500'}`}>
                          {formatNumber(adSet.conversations)}
                        </span>
                      </td>
                    )}
                    {visibleColumns.spend && <td className="px-4 py-3 text-right font-medium text-slate-300">{formatCurrency(adSet.spend)}</td>}
                  </tr>
                ))}
                {filteredCampaigns.length === 0 && (
                  <tr>
                    <td colSpan={13} className="px-6 py-12 text-center text-slate-500">
                      {loading ? "Carregando dados..." : "Nenhum dado encontrado para as 12 unidades oficiais."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}