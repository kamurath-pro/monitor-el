import { AdSet, CampaignStatus, DashboardData, RawDailyData, getUnitFromCampaignName } from '../types';

const SHEET_ID = '1KDSC0qhO7d08zXJqxlfgxlSW0kxMY40WRlqnf86_To4';
const CSV_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv`;

export const fetchCampaignsFromSheet = async (): Promise<DashboardData> => {
  try {
    const response = await fetch(CSV_URL);
    if (!response.ok) throw new Error("Falha ao acessar planilha");
    const text = await response.text();
    return parseCSV(text);
  } catch (error) {
    console.error("Error fetching sheet:", error);
    return { adSets: [], rawDailyData: [] };
  }
};

const parseCSV = (csvText: string): DashboardData => {
  const lines = csvText.split('\n').map(line => line.trim()).filter(line => line.length > 0);
  if (lines.length < 2) return { adSets: [], rawDailyData: [] };

  const splitCSV = (str: string) => {
    const arr = [];
    let quote = false;
    let col = '';
    for (let c of str) {
      if (c === '"') { quote = !quote; continue; }
      if (c === ',' && !quote) { arr.push(col); col = ''; continue; }
      col += c;
    }
    arr.push(col);
    return arr;
  };

  const headers = splitCSV(lines[0]).map(h => h.toLowerCase().trim());

  // Lógica de busca por prioridade de palavra-chave.
  // Procura todas as colunas usando a primeira palavra-chave. Se achar, retorna.
  // Se não, tenta a segunda, e assim por diante.
  // Isso garante que 'amount spent (account level)' seja escolhido antes de 'amount spent' se ambos existirem.
  const findIndex = (keywords: string[]) => {
    for (const k of keywords) {
      const index = headers.findIndex(h => h === k || h.includes(k));
      if (index !== -1) return index;
    }
    return -1;
  };
  
  // Mapeamento Robusto de Colunas
  const idxName = findIndex(['conjunto', 'ad set', 'adset', 'grupo de anúncios', 'nome do conjunto', 'name', 'ad set name']);
  const idxAccountName = findIndex(['account name', 'nome da conta', 'conta']); // Importante para identificar unidade
  
  // Status Columns
  let idxStatus = findIndex(['effective_status', 'status efetivo', 'delivery status', 'status']);
  if (idxStatus === -1) idxStatus = findIndex(['veiculação', 'delivery', 'estado']);

  // Critical Columns for Account Health
  const idxAccountStatus = findIndex(['account_status', 'status da conta', 'account status', 'status conta']);
  const idxDailyBudget = findIndex(['daily_budget', 'orçamento diário', 'budget daily']);
  const idxLifetimeBudget = findIndex(['lifetime_budget', 'orçamento total', 'budget lifetime']);

  // Feedback/Error Reason
  const idxFeedback = findIndex(['ad_review_feedback', 'feedback', 'motivo', 'reason', 'erro', 'error']);
  
  // Creative Details
  const idxThumb = findIndex(['ad_creative_thumbnail_url', 'thumbnail', 'imagem', 'image_url', 'url da imagem', 'preview', 'creative url']);
  const idxBody = findIndex(['ad_creative_body', 'creative_body', 'texto principal', 'texto', 'body', 'text', 'ad text']);
  const idxTitle = findIndex(['ad_creative_link_title', 'creative_link_title', 'título', 'title', 'headline', 'ad title']);

  // Metrics
  // Prioridade absoluta para "amount spent (account level)"
  const idxSpend = findIndex(['amount spent (account level)', 'valor usado', 'valor gasto', 'gasto', 'spend', 'amount', 'investimento', 'cost', 'amount spent']);
  
  const idxImpr = findIndex(['impressões', 'impressions']);
  const idxClicks = findIndex(['cliques', 'clicks', 'cliques no link', 'link clicks']);
  const idxReach = findIndex(['alcance', 'reach']);
  const idxEng = findIndex(['engajamento', 'engagement', 'envolvimentos', 'post engagement']);
  const idxMsgs = findIndex(['mensagens', 'messages', 'conversas', 'conversations', 'iniciadas', 'new messaging conversations', 'messaging conversations started']);
  const idxDate = findIndex(['dia', 'day', 'data', 'date', 'início', 'start', 'reporting starts']);
  
  const idxFreq = findIndex(['frequência', 'frequency', 'freq']);
  const idxCPM = findIndex(['cpm', 'custo por mil', 'cost per 1,000 impressions']);
  const idxCTR = findIndex(['ctr', 'taxa de cliques', 'ctr (todos)', 'ctr (all)']);
  const idxCPC = findIndex(['cpc', 'custo por clique', 'cpc (all)', 'cost per link click']);

  // Parser numérico inteligente (BR vs US)
  const parseNum = (val: string) => {
    if (!val) return 0;
    // Remove R$, espaços e %
    let clean = val.replace(/[R$\s%]/g, '');
    
    // Detecção de formato:
    // Se tem vírgula e ponto: 
    //   1.234,56 -> BR -> remove ponto, troca vírgula por ponto
    //   1,234.56 -> US -> remove vírgula
    
    const lastComma = clean.lastIndexOf(',');
    const lastDot = clean.lastIndexOf('.');

    if (lastComma > -1 && lastDot > -1) {
        if (lastComma > lastDot) { // Formato BR (1.234,56)
            clean = clean.replace(/\./g, '').replace(',', '.');
        } else { // Formato US (1,234.56)
            clean = clean.replace(/,/g, '');
        }
    } else if (lastComma > -1) {
        // Apenas vírgula. Simplificação: Troca vírgula por ponto (Padrão BR predominante)
        clean = clean.replace(',', '.');
    }
    
    const num = parseFloat(clean);
    return isNaN(num) ? 0 : num;
  };

  const parseDate = (val: string): Date | null => {
    if (!val) return null;
    // Tenta ISO YYYY-MM-DD
    if (val.match(/^\d{4}-\d{2}-\d{2}$/)) {
      const parts = val.split('-');
      return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
    }
    // Tenta BR DD/MM/YYYY
    if (val.match(/^\d{1,2}\/\d{1,2}\/\d{2,4}$/)) {
      const parts = val.split('/');
      return new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
    }
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d;
  };

  const cleanFeedback = (val: string): string => {
    if (!val) return '';
    let clean = val.replace(/['"]/g, ''); 
    if (clean.includes('global') && clean.includes('reason')) {
        const match = clean.match(/reason\s*:\s*([^,}]+)/);
        if (match) return match[1].trim();
    }
    return clean.replace(/_/g, ' ').toLowerCase();
  };

  const cleanText = (val: string): string | undefined => {
    if (!val) return undefined;
    return val.replace(/['"]+/g, '').trim();
  };

  // Aggregation Maps
  const adSetsMap = new Map<string, AdSet>();
  const rawDailyData: RawDailyData[] = [];

  lines.slice(1).forEach((line, index) => {
    const cols = splitCSV(line);
    if (cols.length < 2) return;

    let rowDate = new Date();
    if (idxDate > -1) {
      const parsed = parseDate(cols[idxDate]);
      if (parsed) rowDate = parsed;
    }

    const rawName = idxName > -1 ? cols[idxName] : 'Sem Nome';
    const name = rawName.replace(/['"]+/g, '');
    
    // Tenta pegar o nome da conta (unidade) da coluna Account Name se existir, senão tenta deduzir do nome da campanha
    let unitRaw = idxAccountName > -1 ? cols[idxAccountName] : name;
    let unit = getUnitFromCampaignName(unitRaw);
    
    // Fallback: se não achou na conta, tenta no nome do conjunto
    if (unit === 'Outras / Indefinido' && idxAccountName > -1) {
        unit = getUnitFromCampaignName(name);
    }

    const spend = idxSpend > -1 ? parseNum(cols[idxSpend]) : 0;
    const conversations = idxMsgs > -1 ? parseNum(cols[idxMsgs]) : 0;
    
    // 1. Raw Data (Always add for charts)
    rawDailyData.push({
      date: rowDate.toISOString().split('T')[0],
      accountName: unit,
      spend,
      conversations
    });

    // 2. Ad Sets Aggregation
    if (name && name !== 'Sem Nome') {
        const rawStatus = (idxStatus > -1 ? cols[idxStatus] : '').toUpperCase();
        const accountStatus = idxAccountStatus > -1 ? parseNum(cols[idxAccountStatus]) : undefined;
        
        let status = CampaignStatus.UNKNOWN;
        let forcedErrorMessage = undefined;

        if (accountStatus === 2) {
            status = CampaignStatus.ERROR;
            forcedErrorMessage = "CONTA DESATIVADA (Status 2)";
        } else if (accountStatus === 3) {
            status = CampaignStatus.PAYMENT_ISSUE;
            forcedErrorMessage = "FALTA PAGAMENTO (Status 3)";
        } else {
            if (rawStatus.includes('ATIV') || rawStatus.includes('ACTIVE')) status = CampaignStatus.ACTIVE;
            else if (rawStatus.includes('PAUS') || rawStatus.includes('SCHEDULED') || rawStatus.includes('ARCHIVED')) status = CampaignStatus.PAUSED;
            else if (rawStatus.includes('REJEIT') || rawStatus.includes('REJECT') || rawStatus.includes('DISAPPROVED') || rawStatus.includes('ISSUE')) status = CampaignStatus.REJECTED;
            else if (rawStatus.includes('ERRO') || rawStatus.includes('ERROR')) status = CampaignStatus.ERROR;
            else if (rawStatus.includes('APRENDIZADO') || rawStatus.includes('LEARNING')) status = CampaignStatus.LEARNING_LIMITED;
            else if (rawStatus.includes('BILLING') || rawStatus.includes('PAGAMENTO') || rawStatus.includes('SETTLEMENT')) status = CampaignStatus.PAYMENT_ISSUE;
            else if (rawStatus.includes('BUDGET') || rawStatus.includes('ORÇAMENTO')) {
                status = CampaignStatus.PAUSED; 
                forcedErrorMessage = "Orçamento esgotado";
            }
            else if (rawStatus.includes('ANÁLISE') || rawStatus.includes('REVIEW')) status = CampaignStatus.ACTIVE;
        }

        const errorMessage = forcedErrorMessage 
            ? forcedErrorMessage 
            : ((idxFeedback > -1 && cols[idxFeedback]) ? cleanFeedback(cols[idxFeedback]) : undefined);

        const thumbnailUrl = (idxThumb > -1 && cols[idxThumb]) ? cols[idxThumb].replace(/['"]+/g, '') : undefined;
        const adBody = (idxBody > -1 && cols[idxBody]) ? cleanText(cols[idxBody]) : undefined;
        const adTitle = (idxTitle > -1 && cols[idxTitle]) ? cleanText(cols[idxTitle]) : undefined;
        const budget = idxDailyBudget > -1 ? parseNum(cols[idxDailyBudget]) : (idxLifetimeBudget > -1 ? parseNum(cols[idxLifetimeBudget]) : undefined);

        const impressions = idxImpr > -1 ? parseNum(cols[idxImpr]) : 0;
        const clicks = idxClicks > -1 ? parseNum(cols[idxClicks]) : 0;
        const reach = idxReach > -1 ? parseNum(cols[idxReach]) : 0;
        const engagement = idxEng > -1 ? parseNum(cols[idxEng]) : 0;
        const frequency = idxFreq > -1 ? parseNum(cols[idxFreq]) : 0;
        const cpm = idxCPM > -1 ? parseNum(cols[idxCPM]) : 0;
        const ctr = idxCTR > -1 ? parseNum(cols[idxCTR]) : 0;
        const cpc = idxCPC > -1 ? parseNum(cols[idxCPC]) : 0;

        const key = `${unit}|${name}`;

        if (adSetsMap.has(key)) {
            const existing = adSetsMap.get(key)!;
            existing.spend += spend;
            existing.impressions += impressions;
            existing.clicks += clicks;
            existing.reach += reach;
            existing.engagement += engagement;
            existing.conversations += conversations;
            
            existing.frequency = Math.max(existing.frequency, frequency);
            existing.cpm = cpm > 0 ? (existing.cpm + cpm) / 2 : existing.cpm; 
            existing.ctr = ctr > 0 ? (existing.ctr + ctr) / 2 : existing.ctr;
            existing.cpc = cpc > 0 ? (existing.cpc + cpc) / 2 : existing.cpc;

            if (status === CampaignStatus.PAYMENT_ISSUE) existing.status = CampaignStatus.PAYMENT_ISSUE;
            else if (status === CampaignStatus.ERROR && existing.status !== CampaignStatus.PAYMENT_ISSUE) existing.status = CampaignStatus.ERROR;
            else if (status === CampaignStatus.REJECTED && existing.status !== CampaignStatus.ERROR && existing.status !== CampaignStatus.PAYMENT_ISSUE) existing.status = CampaignStatus.REJECTED;
            
            if (rowDate > new Date(existing.lastUpdated.split('/').reverse().join('-'))) {
                 existing.lastUpdated = rowDate.toLocaleDateString('pt-BR');
            }

            if (errorMessage && !existing.errorMessage) existing.errorMessage = errorMessage;
            if (thumbnailUrl && !existing.thumbnailUrl) existing.thumbnailUrl = thumbnailUrl;

        } else {
            adSetsMap.set(key, {
                id: `adset-${index}`,
                accountName: unit,
                name: name,
                status,
                errorMessage,
                thumbnailUrl,
                adBody,
                adTitle,
                accountStatus,
                budget,
                spend,
                impressions,
                clicks,
                reach,
                engagement,
                conversations,
                frequency,
                cpm,
                ctr,
                cpc,
                lastUpdated: rowDate.toLocaleDateString('pt-BR')
            });
        }
    }
  });

  return {
    adSets: Array.from(adSetsMap.values()),
    rawDailyData
  };
};