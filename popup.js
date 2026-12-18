const toggleButton = document.getElementById("toggleButton");
const statusText = document.getElementById("statusText");
const statusDescription = document.getElementById("statusDescription");
const statusDot = document.getElementById("statusDot");
const blockedCount = document.getElementById("blockedCount");

const RULESET_ID = "regras_anuncios";

// Verifica disponibilidade do armazenamento
function storageAvailable() {
  return Boolean(chrome.storage?.local);
}

// Consulta o estado da proteção
async function checkStatus() {
  try {
    const enabledRules =
      await chrome.declarativeNetRequest.getEnabledRulesets();

    console.log("Retorno da API:", enabledRules);
    console.log("É um array?", Array.isArray(enabledRules));

    const isActive = enabledRules.includes(RULESET_ID);

    updateInterface(isActive);

  } catch (error) {
    console.error("Erro ao verificar proteção:", error);
  }
}

// Atualiza a interface
function updateInterface(isActive) {
  statusText.textContent = isActive
    ? "Proteção ativada"
    : "Proteção desativada";

  statusDescription.textContent = isActive
    ? "Seu navegador está protegido"
    : "Os filtros estão desligados";

  statusDot.className = isActive
    ? "status-dot active"
    : "status-dot inactive";

  toggleButton.textContent = isActive
    ? "Desativar proteção"
    : "Ativar proteção";
}

// Consulta o contador
async function updateCounter() {
  if (!storageAvailable()) {
    blockedCount.textContent = "N/D";
    console.error("API chrome.storage indisponível.");
    return;
  }

  try {
    const data = await chrome.storage.local.get("blockedCount");
    blockedCount.textContent = data.blockedCount ?? 0;

  } catch (error) {
    blockedCount.textContent = "Erro";
    console.error("Erro ao consultar contador:", error);
  }
}

// Liga ou desliga a proteção
toggleButton.addEventListener("click", async () => {
  toggleButton.disabled = true;

  try {
    const enabledRules =
      await chrome.declarativeNetRequest.getEnabledRulesets();

    const isActive = enabledRules.includes(RULESET_ID);

    await chrome.declarativeNetRequest.updateEnabledRulesets({
      enableRulesetIds: isActive ? [] : [RULESET_ID],
      disableRulesetIds: isActive ? [RULESET_ID] : []
    });

    updateInterface(!isActive);

  } catch (error) {
    console.error("Erro ao alterar proteção:", error);
    statusText.textContent = "Erro na proteção";
    statusDescription.textContent = "Não foi possível alterar os filtros";

  } finally {
    toggleButton.disabled = false;
  }
});

// Observa alterações no armazenamento
if (storageAvailable() && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local" && changes.blockedCount) {
      blockedCount.textContent =
        changes.blockedCount.newValue ?? 0;
    }
  });
}

// Inicializa a interface
checkStatus();
updateCounter();