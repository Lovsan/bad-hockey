/* Bad Hockey 2.0 navigation and roster presentation. Keeps legacy game element IDs intact. */
(() => {
  const init = () => {
    if (document.getElementById("bh2Nav")) return;
    const header = document.querySelector("header");
    if (!header) return;
    const nav = document.createElement("nav");
    nav.id = "bh2Nav";
    nav.className = "bh2-nav";
    nav.setAttribute("aria-label", "Main navigation");
    nav.innerHTML = '<a class="bh2-brand" href="#top">BAD <span>HOCKEY</span><small>2.0</small></a><div class="bh2-links"><a href="#play">PLAY</a><a href="#teamsHub">TEAMS</a><a href="#settingsPanel">SETTINGS</a><a href="#about">ABOUT</a></div><a class="bh2-nav-cta" href="#play">ENTER THE RINK ↗</a>';
    header.parentNode.insertBefore(nav, header);
    header.id = "top";

    const teamSection = document.createElement("section");
    teamSection.id = "teamsHub";
    teamSection.className = "bh2-teams-hub";
    teamSection.innerHTML = '<div class="bh2-section-kicker">INTERNATIONAL HOCKEY</div><h2>CHOOSE YOUR <span>NATION</span></h2><p>Four original nations expanded into a global lineup. Pick your side in the match setup below.</p><div class="bh2-team-grid" id="bh2TeamGrid"></div><a class="bh2-inline-link" href="#play">SELECT TEAMS &amp; VIEW ROSTERS ↓</a>';
    const play = document.getElementById("play");
    if (play) play.parentNode.insertBefore(teamSection, play);

    const grid = document.getElementById("bh2TeamGrid");
    const teams = [
      ["CANADA","CAN","#e52235"],["FINLAND","FIN","#2776d2"],["SWEDEN","SWE","#e7c52d"],["USA","USA","#4387d8"],
      ["NORWAY","NOR","#d71920"],["CZECHIA","CZE","#11457e"],["SLOVAKIA","SVK","#0b4ea2"],["SWITZERLAND","SUI","#d52b1e"],
      ["GERMANY","GER","#d5b33c"],["DENMARK","DEN","#c8102e"],["LATVIA","LAT","#9e1b34"],["GREAT BRITAIN","GBR","#012169"]
    ];
    if (grid) grid.innerHTML = teams.map(([name,code,color],i) => '<article class="bh2-team-card" style="--team:'+color+'"><span class="bh2-team-number">'+String(i+1).padStart(2,"0")+'</span><strong>'+name+'</strong><small>'+code+'</small></article>').join("");

    document.querySelectorAll('.bh2-nav a[href^="#"], .bh2-inline-link').forEach(link => {
      link.addEventListener("click", e => {
        const target = document.querySelector(link.getAttribute("href"));
        if (target) { e.preventDefault(); target.scrollIntoView({behavior:"smooth",block:"start"}); }
      });
    });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
