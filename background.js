
// ==========================================
// CONFIGURAÇÕES
// ==========================================

const FILTERS_URL =
  "https://raw.githubusercontent.com/tiautopf-ctrl/ADBlock/main/filters.json";

const ALARM_NAME = "atualizarFiltros";
const UPDATE_INTERVAL = 360; // 6 horas

// Faixa exclusiva para as regras baixadas do GitHub
const RULE_ID_BASE = 100000;
const MAX_FILTERS = 5000;

// ==========================================
// CONTADOR DE BLOQUEIOS
// ==========================================

let countQueue = Promise.resolve();

chrome.declarativeNetRequest.onRuleMatchedDebug.addListener(() => {

  countQueue = countQueue.then(async () => {

    const data = await chrome.storage.local.get("blockedCount");

    const currentCount = data.blockedCount || 0;

    await chrome.storage.local.set({
      blockedCount: currentCount + 1
    });

  }).catch((error) => {
    console.error("Erro ao atualizar contador:", error);
  });

});

// ==========================================
// VALIDAR DOMÍNIOS
// ==========================================

function validateDomain(domain) {

  if (typeof domain !== "string") {
    return false;
  }

  domain = domain.trim().toLowerCase();

  const domainPattern =
    /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

  return domainPattern.test(domain);
}

// ==========================================
// CONVERTER DOMÍNIOS EM REGRAS
// ==========================================

function convertDomainsToRules(domains) {

  if (!Array.isArray(domains)) {
    throw new Error("A lista de domínios não é válida.");
  }

  const uniqueDomains = [...new Set(
    domains
      .filter(validateDomain)
      .map(domain => domain.trim().toLowerCase())
  )];

  if (uniqueDomains.length === 0) {
    throw new Error("Nenhum domínio válido foi encontrado.");
  }

  if (uniqueDomains.length > MAX_FILTERS) {
    throw new Error("A lista ultrapassou o limite de filtros.");
  }

  return uniqueDomains.map((domain, index) => ({

    id: RULE_ID_BASE + index,

    priority: 1,

    action: {
      type: "block"
    },

    condition: {
      urlFilter: `||${domain}^`,

      resourceTypes: [
        "script",
        "image",
        "xmlhttprequest",
        "sub_frame",
        "other"
      ]
    }

  }));
}

// ==========================================
// BAIXAR FILTROS DO GITHUB
// ==========================================

async function downloadFilters() {

  const response = await fetch(FILTERS_URL, {
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error(
      `Erro ao baixar filtros: HTTP ${response.status}`
    );
  }

  const data = await response.json();

  if (!data || !Array.isArray(data.domains)) {
    throw new Error("Formato do arquivo filters.json inválido.");
  }

  return data;
}

// ==========================================
// ATUALIZAR REGRAS DINÂMICAS
// ==========================================

async function updateFilters() {

  try {

    console.log("Iniciando atualização dos filtros...");

    const data = await downloadFilters();

    const newRules = convertDomainsToRules(data.domains);

    // Recupera as regras dinâmicas existentes
    const existingRules =
      await chrome.declarativeNetRequest.getDynamicRules();

    // Remove somente as regras administradas por este atualizador
    const oldRuleIds = existingRules
      .filter(rule =>
        rule.id >= RULE_ID_BASE &&
        rule.id < RULE_ID_BASE + MAX_FILTERS
      )
      .map(rule => rule.id);

    // Atualiza as regras de forma atômica
    await chrome.declarativeNetRequest.updateDynamicRules({

      removeRuleIds: oldRuleIds,

      addRules: newRules

    });

    // Registra a atualização
    await chrome.storage.local.set({

      lastFilterUpdate: Date.now(),

      filterVersion: data.version || 1,

      dynamicFilterCount: newRules.length

    });

    console.log("Filtros atualizados com sucesso!");
    console.log("Quantidade de domínios:", newRules.length);

  } catch (error) {

    console.error("Erro ao atualizar filtros:", error);

  }

}

// ==========================================
// AGENDAMENTO AUTOMÁTICO
// ==========================================

function scheduleFilterUpdates() {

  chrome.alarms.create(ALARM_NAME, {

    delayInMinutes: 1,

    periodInMinutes: UPDATE_INTERVAL

  });

}

// Atualização quando a extensão é instalada
chrome.runtime.onInstalled.addListener(() => {

  console.log("Meu AdBlock instalado ou atualizado.");

  scheduleFilterUpdates();

  updateFilters();

});

// Atualização quando o navegador inicia
chrome.runtime.onStartup.addListener(() => {

  console.log("Navegador iniciado.");

  scheduleFilterUpdates();

  updateFilters();

});

// Executa quando o alarme dispara
chrome.alarms.onAlarm.addListener((alarm) => {

  if (alarm.name === ALARM_NAME) {

    console.log("Executando atualização programada.");

    updateFilters();

  }

});