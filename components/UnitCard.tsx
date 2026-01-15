import React from 'react';
import { AdSet, CampaignStatus, UNIT_BUDGETS, ESPACOLASER_UNITS } from '../types';
import { Building2, AlertTriangle, CheckCircle2, XCircle, Tag } from 'lucide-react';

interface UnitCardProps {
  name: string;
  campaigns: AdSet[];
  onClick: () => void;
  isSelected: boolean;
}

// Taxa de imposto: R$ 121,50 a cada R$ 1.000,00 = 12.15%
const TAX_RATE = 0.1215;

export const UnitCard: React.FC<UnitCardProps> = ({ name, campaigns, onClick, isSelected }) => {
  const totalSpend = campaigns.reduce((acc, c) => acc + c.spend, 0);
  const activeCount = campaigns.filter(c => c.status === CampaignStatus.ACTIVE).length;
  
  const errorCount = campaigns.filter(c => c.status === CampaignStatus.ERROR).length;
  const rejectedCount = campaigns.filter(c => c.status === CampaignStatus.REJECTED).length;

  const budget = UNIT_BUDGETS[name] || 0;
  
  // Tax Calculation
  const estimatedTax = totalSpend * TAX_RATE;
  
  // Percentages for the bar
  const spendPercentage = budget > 0 ? (totalSpend / budget) * 100 : 0;
  const taxPercentage = budget > 0 ? (estimatedTax / budget) * 100 : 0;

  const remaining = Math.max(0, budget - totalSpend);
  
  // Progress Bar Color Logic (Based on Media Spend)
  let progressColor = "bg-blue-500";
  if (spendPercentage > 100) progressColor = "bg-red-500";
  else if (spendPercentage > 85) progressColor = "bg-amber-500";
  else if (spendPercentage > 0) progressColor = "bg-emerald-500";

  const formatCurrency = (val: number) => 
    new Intl.NumberFormat('pt-BR', { 
      style: 'currency', 
      currency: 'BRL', 
      notation: val > 9999 ? "compact" : "standard",
      maximumFractionDigits: 0 
    }).format(val);

  // Find Prefix (Reverse Lookup from ESPACOLASER_UNITS)
  const prefix = Object.entries(ESPACOLASER_UNITS).find(([_, val]) => val === name)?.[0] || 'EL';

  // Card Status Logic (Colors)
  let statusBorder = "border-slate-800 hover:border-slate-700";
  let statusBg = "bg-slate-900 hover:bg-slate-800/50";
  let statusBadge = null;

  if (errorCount > 0) {
     statusBorder = "border-red-900/60";
     statusBg = "bg-red-950/10";
     statusBadge = (
        <div className="flex items-center text-xs font-bold text-red-400 bg-red-950/40 px-2 py-1 rounded-full border border-red-900/30">
            <XCircle className="w-3 h-3 mr-1" />
            {errorCount} Erro{errorCount > 1 ? 's' : ''}
        </div>
     );
  } else if (rejectedCount > 0) {
     statusBorder = "border-amber-900/60";
     statusBg = "bg-amber-950/10";
     statusBadge = (
        <div className="flex items-center text-xs font-bold text-amber-400 bg-amber-950/40 px-2 py-1 rounded-full border border-amber-900/30">
            <AlertTriangle className="w-3 h-3 mr-1" />
            {rejectedCount} Rejeitado{rejectedCount > 1 ? 's' : ''}
        </div>
     );
  }

  if (isSelected) {
      statusBorder = errorCount > 0 ? "border-red-500 ring-1 ring-red-500" : (rejectedCount > 0 ? "border-amber-500 ring-1 ring-amber-500" : "border-blue-500 ring-1 ring-blue-500");
      statusBg = errorCount > 0 ? "bg-red-950/20" : (rejectedCount > 0 ? "bg-amber-950/20" : "bg-blue-900/20");
  }

  return (
    <div 
      onClick={onClick}
      className={`
        cursor-pointer rounded-xl p-4 border transition-all duration-200 relative overflow-hidden group
        ${statusBorder} ${statusBg}
      `}
    >
      <div className="flex items-start justify-between mb-3 relative z-10">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-slate-500 bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800 tracking-wider">
                {prefix}
            </span>
            {statusBadge}
          </div>
          <h4 className={`text-sm font-semibold truncate max-w-[150px] ${isSelected ? 'text-blue-200' : 'text-slate-300'}`} title={name}>
            {name}
          </h4>
        </div>
      </div>

      <div className="space-y-3 relative z-10">
        {/* Budget Progress */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-slate-500">Orçamento</span>
            <div className="flex items-center gap-2">
              {remaining > 0 && (
                <span className="text-[10px] text-slate-500 font-normal">
                   ({formatCurrency(remaining)})
                </span>
              )}
              <span className={`font-medium ${spendPercentage > 100 ? 'text-red-400' : 'text-slate-300'}`}>
                {spendPercentage.toFixed(0)}%
              </span>
            </div>
          </div>
          
          {/* Multi-segment Progress Bar */}
          <div className="h-1.5 w-full bg-slate-800 rounded-full flex overflow-hidden">
            {/* Media Spend Segment */}
            <div 
              className={`h-full transition-all duration-500 ${progressColor}`} 
              style={{ width: `${Math.min(spendPercentage, 100)}%` }}
            />
            {/* Tax Segment - Yellow */}
            <div 
               className="h-full bg-yellow-400/80 transition-all duration-500"
               style={{ width: `${Math.min(taxPercentage, 100 - Math.min(spendPercentage, 100))}%` }}
               title="Impostos Estimados"
            />
          </div>

          <div className="flex justify-between text-xs mt-1 items-start">
             <div className="flex flex-col">
                 <span className="text-slate-200 font-bold leading-none">{formatCurrency(totalSpend)}</span>
                 <span className="text-[9px] text-yellow-500/80 font-medium mt-0.5" title="Estimativa de impostos (12,15%)">
                    + {formatCurrency(estimatedTax)} imp.
                 </span>
             </div>
             <span className="text-slate-500 mt-0.5">de {formatCurrency(budget)}</span>
          </div>
        </div>

        {/* Active Count */}
        <div className="pt-2 border-t border-slate-800/50 flex justify-between items-center">
          <span className="text-xs text-slate-500">Conjuntos Ativos</span>
          <div className="flex items-center gap-1 text-xs text-emerald-400 bg-emerald-950/20 px-1.5 py-0.5 rounded">
            <CheckCircle2 className="w-3 h-3" />
            {activeCount}
          </div>
        </div>
      </div>
    </div>
  );
};