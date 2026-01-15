import React from 'react';
import { DollarSign } from 'lucide-react';

interface InvestmentCardProps {
  spend: number;
  budget: number;
}

// Taxa de imposto: R$ 121,50 a cada R$ 1.000,00 = 12.15%
const TAX_RATE = 0.1215;

export const InvestmentCard: React.FC<InvestmentCardProps> = ({ spend, budget }) => {
  const estimatedTax = spend * TAX_RATE;
  
  // Porcentagens
  const spendPercentage = budget > 0 ? (spend / budget) * 100 : 0;
  const taxPercentage = budget > 0 ? (estimatedTax / budget) * 100 : 0;
  const remaining = Math.max(0, budget - spend);

  // Cor da barra baseada no gasto
  let progressColor = "bg-emerald-500";
  if (spendPercentage > 100) progressColor = "bg-red-500";
  else if (spendPercentage > 85) progressColor = "bg-amber-500";

  const formatCurrency = (val: number) => 
    new Intl.NumberFormat('pt-BR', { 
      style: 'currency', 
      currency: 'BRL', 
      notation: val > 9999 ? "compact" : "standard", // Compacta apenas números grandes
      maximumFractionDigits: 0 
    }).format(val);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-sm flex flex-col justify-between h-full relative overflow-hidden">
      {/* Background Decor */}
      <div className="absolute top-0 right-0 p-4 opacity-5">
        <DollarSign className="w-24 h-24" />
      </div>

      <div className="flex items-center justify-between mb-4 relative z-10">
        <h3 className="text-sm font-medium text-emerald-400">Investimento Total</h3>
        <div className="p-2 bg-emerald-900/20 rounded-lg text-emerald-400">
          <DollarSign className="w-5 h-5" />
        </div>
      </div>

      <div className="space-y-4 relative z-10">
        <div className="flex flex-col">
            <span className="text-xl font-bold text-white tracking-tight">
                {formatCurrency(spend)}
            </span>
            <span className="text-xs text-yellow-500/90 font-medium">
                + {formatCurrency(estimatedTax)} impostos (est.)
            </span>
        </div>

        <div className="space-y-1.5">
            <div className="flex justify-between text-xs items-end">
                <span className="text-slate-400">Meta: <span className="text-slate-200">{formatCurrency(budget)}</span></span>
                <span className={`font-bold ${spendPercentage > 100 ? 'text-red-400' : 'text-emerald-400'}`}>
                    {spendPercentage.toFixed(0)}%
                </span>
            </div>

            {/* Barra de Progresso Combinada */}
            <div className="h-2.5 w-full bg-slate-800 rounded-full flex overflow-hidden">
                <div 
                    className={`h-full transition-all duration-500 ${progressColor}`} 
                    style={{ width: `${Math.min(spendPercentage, 100)}%` }}
                />
                <div 
                    className="h-full bg-yellow-400/80 transition-all duration-500"
                    style={{ width: `${Math.min(taxPercentage, 100 - Math.min(spendPercentage, 100))}%` }}
                    title="Fatia de Impostos"
                />
            </div>

            <div className="flex justify-between text-[10px] text-slate-500 pt-0.5">
                <span>Mídia + Imposto</span>
                {remaining > 0 ? (
                    <span>Resta: {formatCurrency(remaining)}</span>
                ) : (
                    <span className="text-red-400 font-medium">Esgotado</span>
                )}
            </div>
        </div>
      </div>
    </div>
  );
};