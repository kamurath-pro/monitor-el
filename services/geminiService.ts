import { GoogleGenAI, Type } from "@google/genai";
import { AdSet, AnalysisResult } from '../types';

const getAiClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    throw new Error("API Key not found");
  }
  return new GoogleGenAI({ apiKey });
};

export const analyzeCampaigns = async (campaigns: AdSet[], customQuestion?: string): Promise<AnalysisResult> => {
  try {
    const ai = getAiClient();
    
    let instructions = `
      Analise os dados de anúncios do Facebook (Espaçolaser).
      
      PERSONA: Você é um Consultor de Negócios Sênior explicando resultados para um DONO DE EMPRESA (Franqueado).
      
      REGRA DE OURO (LINGUAGEM):
      1. NÃO use "tecnês" solto. Se usar uma sigla, explique o que significa para o bolso dele.
         - Em vez de "O CPC aumentou", diga "O custo para trazer cada pessoa (CPC) ficou mais caro".
         - Em vez de "CTR baixo", diga "O anúncio não está chamando atenção (CTR baixo)".
      2. Seja direto, curto e focado em DINHEIRO (Investimento vs Resultado).
      
      CRITÉRIOS DE ANÁLISE:
      1. **Problemas Críticos:** Se houver status REJECTED, ERROR ou PAYMENT_ISSUE, isso é prioridade zero. Avise para resolver imediatamente.
      2. **Fadiga:** Se a frequência for alta (> 3.5), diga que "as mesmas pessoas estão vendo o anúncio muitas vezes, hora de trocar a imagem".
      3. **Oportunidade:** Se o custo por conversa estiver barato e o volume alto, sugira colocar mais dinheiro lá.
    `;

    if (customQuestion) {
        instructions += `
            \nCONTEXTO: O usuário fez uma pergunta específica: "${customQuestion}".
            Responda EXCLUSIVAMENTE essa dúvida, usando a linguagem simples definida acima. Use os dados para provar seu ponto.
        `;
    } else {
        instructions += `
            \nMODO PADRÃO:
            Faça um resumo geral da saúde da conta.
            Se tudo estiver "verde" (sem erros), sugira uma ação de crescimento (onde escalar).
            Se houver erros, foque 100% em como resolver.
        `;
    }

    const prompt = `
      ${instructions}

      Gere um JSON com:
      1. summary: Resumo didático de 2 frases sobre a situação atual.
      2. alerts: Lista de avisos importantes (ex: contas paradas, anúncios rejeitados).
      3. recommendations: Ações práticas para o dono do negócio (ex: "Aumentar verba na unidade X", "Trocar criativo na unidade Y").

      Dados das Campanhas:
      ${JSON.stringify(campaigns.map(c => ({
        nome: c.name,
        unidade: c.accountName,
        status: c.status,
        gasto: c.spend,
        conversas: c.conversations,
        frequencia: c.frequency,
        ctr: c.ctr,
        cpc: c.cpc,
        orcamento: c.budget
      })))}
    `;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            alerts: { 
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            recommendations: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            }
          }
        }
      }
    });

    const resultText = response.text;
    if (!resultText) return { summary: "Não consegui ler os dados corretamente.", alerts: [], recommendations: [] };
    
    return JSON.parse(resultText) as AnalysisResult;

  } catch (error) {
    console.error("Gemini analysis error:", error);
    return {
      summary: "O sistema de inteligência está temporariamente indisponível.",
      alerts: ["Verifique sua conexão."],
      recommendations: []
    };
  }
};