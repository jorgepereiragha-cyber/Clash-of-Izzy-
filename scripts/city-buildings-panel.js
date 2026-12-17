import { cityBuildingsView } from "/city-buildings-catalog.js";

// Painel dos edifícios da cidade na ordem do manifesto. Só apresentação:
// treino, produção, defesa e filas continuam nos sistemas existentes.
const view = cityBuildingsView();
const fmt = (n) => n.toLocaleString("pt-BR");
const costText = (cost) => !cost ? "fundação"
  : [["wood", "madeira"], ["stone", "pedra"], ["food", "comida"], ["iron", "ferro"]]
    .filter(([r]) => cost[r] > 0).map(([r, label]) => fmt(cost[r]) + " " + label).join(" · ");
const milestone = (step) => `<li><strong>${step.label}</strong> · ${step.requirement} · custo ${costText(step.costToReach)}${step.materials ? " · materiais raros" : ""} · +${step.bonusPercent.toFixed(2).replace(".", ",")}% ${step.efficiency} (desenhado)${step.status === "proposta" ? " · proposta" : ""}</li>`;
const anchor = document.getElementById("cityCatalogue");
if (anchor && !document.getElementById("coiCityBuildings")) {
  const section = document.createElement("section");
  section.id = "coiCityBuildings";
  section.className = "coi-city-buildings";
  section.setAttribute("aria-label", view.title);
  const groups = view.sheets.map((sheet) => `
    <h3>${sheet.title}</h3>
    <div class="coi-city-buildings-grid">${sheet.buildings.map((item) => `
      <article class="coi-city-building${item.status === "proposta" ? " is-proposal" : ""}">
        <div class="coi-city-building-art">${item.art === "em produção" ? "<span>Arte em produção</span>" : `<img data-city-system="${item.system || ""}" src="${item.art}" alt="${item.name} · Clash of Izzy Oficial" loading="lazy" decoding="async">`}</div>
        <strong>${item.name}</strong>
        <small>${item.role}</small>
        <small class="coi-city-building-meta">${item.footprint[0]}×${item.footprint[1]} · ${item.status === "ativo" ? "Sistema ativo" : "Proposta — aguardando servidor, sem bônus aplicado"}</small>
        <small class="coi-city-building-meta">Evolução Nv. 1–30 → Prestígio P1–P7 · ${item.evolution.levelsStatus === "ativo" ? "níveis no sistema da cidade" : "escada em proposta"} · Prestígio em proposta</small>
        <details class="coi-city-building-evolution"><summary>Escada de evolução</summary>
          <ul>${item.evolution.milestones.map(milestone).join("")}</ul>
          <small>${item.evolution.bonusNote}. Prestígio com referência visual dos castelos celestiais P1–P7.</small>
        </details>
        ${item.href ? `<a href="${item.href}">Abrir</a>` : ""}
      </article>`).join("")}
    </div>`).join("");
  section.innerHTML = `<h2>${view.title}</h2>
    <p class="coi-city-buildings-note">${view.counts.active} edifícios ligados aos sistemas da cidade e ${view.counts.proposal} em proposta rotulada. Todos evoluem do nível 1 ao 30 e depois Prestígio P1 a P7. Arte isométrica pintada recortada da folha oficial em ${view.counts.artApplied} de ${view.counts.total} edifícios; os demais seguem com arte em produção, sem trocar o sistema.</p>
    ${groups}`;
  anchor.append(section);
  anchor.hidden = false;
  // The Canvas reuses the same official images. Lazy-load the rest of the catalogue.
  let repaint = 0;
  function schedulePaint() {
    if (!repaint) repaint = requestAnimationFrame(() => {
      repaint = 0;
      window.dispatchEvent(new Event("coi:entity-art-ready"));
    });
  }
  section.addEventListener("load", schedulePaint, true);
  schedulePaint();
}
