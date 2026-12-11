import { cityBuildingsView } from "/city-buildings-catalog.js";

// Painel dos edifícios da cidade na ordem do manifesto. Só apresentação:
// treino, produção, defesa e filas continuam nos sistemas existentes.
const view = cityBuildingsView();
const anchor = document.querySelector(".coi-military-sites");
if (anchor && !document.getElementById("coiCityBuildings")) {
  const section = document.createElement("section");
  section.id = "coiCityBuildings";
  section.className = "coi-city-buildings";
  section.setAttribute("aria-label", view.title);
  const groups = view.sheets.map((sheet) => `
    <h3>${sheet.title}</h3>
    <div class="coi-city-buildings-grid">${sheet.buildings.map((item) => `
      <article class="coi-city-building${item.status === "proposta" ? " is-proposal" : ""}">
        <div class="coi-city-building-art" aria-hidden="true"><span>Arte em produção</span></div>
        <strong>${item.name}</strong>
        <small>${item.role}</small>
        <small class="coi-city-building-meta">${item.footprint[0]}×${item.footprint[1]} · ${item.status === "ativo" ? "Sistema ativo" : "Proposta — aguardando servidor, sem bônus aplicado"}</small>
        ${item.href ? `<a href="${item.href}">Abrir</a>` : ""}
      </article>`).join("")}
    </div>`).join("");
  section.innerHTML = `<h2>${view.title}</h2>
    <p class="coi-city-buildings-note">${view.counts.active} edifícios ligados aos sistemas da cidade e ${view.counts.proposal} em proposta rotulada. Arte isométrica pintada em produção — as folhas chegam para recorte sem trocar o sistema.</p>
    ${groups}`;
  anchor.after(section);
}
