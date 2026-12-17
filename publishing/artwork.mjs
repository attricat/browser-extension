// Fictional supplier page. A 6205 bearing has a 25 mm bore, 52 mm outside diameter and 15 mm width.
const bearing = `<svg viewBox="0 0 300 300" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="steel" x1="0" y1="0" x2="1" y2=".8">
      <stop stop-color="#627489"/><stop offset=".2" stop-color="#eef5fb"/><stop offset=".4" stop-color="#728699"/><stop offset=".6" stop-color="#fcfdff"/><stop offset=".8" stop-color="#91a3b6"/><stop offset="1" stop-color="#e0e9f4"/>
    </linearGradient>
    <linearGradient id="edge" x2=".3" y2="1"><stop stop-color="#25384c"/><stop offset=".5" stop-color="#a8b7c8"/><stop offset="1" stop-color="#354c66"/></linearGradient>
    <linearGradient id="seal" x2=".9" y2=".6"><stop stop-color="#0c192b"/><stop offset=".5" stop-color="#3c5066"/><stop offset="1" stop-color="#122538"/></linearGradient>
    <path id="arc" d="M43 150a107 107 0 0 1 214 0"/>
  </defs>
  <g fill="none" cx="150" cy="150">
    ${[
      [140, 20, 'edge'],
      [139, 17, 'steel'],
      [115, 32, 'seal'],
      [126, 2, 'edge'],
      [105, 2, 'edge'],
      [92, 17, 'steel'],
      [81, 16, 'edge'],
      [74, 2, 'steel'],
    ]
      .map(
        ([r, width, fill]) =>
          `<circle cx="150" cy="150" r="${r}" stroke-width="${width}" stroke="url(#${fill})"/>`,
      )
      .join('')}
  </g>
  <text font-family="monospace" font-size="13" letter-spacing="3" fill="#d5e0ed"><textPath href="#arc" startOffset="50%" text-anchor="middle">6205-2RS</textPath></text>
</svg>`;

export function supplierPage(t, title, number) {
  const specs = [
    [t('Bore diameter', 'Średnica otworu'), '25 mm'],
    [t('Outside diameter', 'Średnica zewnętrzna'), '52 mm'],
    [t('Width', 'Szerokość'), '15 mm'],
    [t('Seals', 'Uszczelnienie'), '2RS'],
  ];
  return `<!doctype html><meta charset=utf-8><title>${title}</title>
  <style>
    *{box-sizing:border-box}body{margin:0;background:#f4f7fa;color:#142942;font:17px Arial,sans-serif}
    header{background:#112944;color:white;height:76px;display:flex;align-items:center;padding:0 44px;gap:40px}
    b{font-size:24px;letter-spacing:-.7px}b:before{content:'';display:inline-block;vertical-align:-3px;border:7px solid #46cef8;border-radius:50%;width:13px;height:13px;margin-right:10px}
    main{margin:30px 44px;width:517px}small{color:#53677b;font-size:15px}h1{font-size:34px;letter-spacing:-1px;margin:17px 0 12px}
    strong{color:#0056b9;font: bold 20px monospace}figure{margin:22px 0;background-color:white;background-image:radial-gradient(#d3e2ef .9px, transparent .9px);background-size:16px 16px;border:1px solid #cfdeec;border-radius:10px;padding:12px 22px;display:flex;align-items:center;gap:22px}
    svg{width:242px}svg+svg{width:208px}h2{font-size:22px;letter-spacing:-.4px;margin:26px 0 10px}section{display:flex;justify-content:space-between;border-bottom:1px solid #d6e0e9;padding:12px 0;color:#435970}section span{font-weight:bold;color:#122844}
  </style>
  <header><b>AXIAL</b>${t('Parts catalog', 'Katalog części')}</header>
  <main><small>${t('Bearings &nbsp; / &nbsp; Ball bearings', 'Łożyska &nbsp; / &nbsp; Łożyska kulkowe')}</small>
    <h1>${title}</h1>${t('Part number', 'Numer części')}: &nbsp;<strong id="sku">${number}</strong>
    <figure>${bearing}
      <svg viewBox="0 0 200 232"><g fill="none" stroke="#386799" stroke-width="1.5">
        <rect x="72" y="29" width="50" height="174" rx="4"/><path d="M72 71H122M72 161H122" stroke-dasharray="5 3"/>
        <path d="M10 116H186" stroke-dasharray="12 4 2 4"/>
        <path d="M68 29H30M68 203H30M39 29V203M34 36L39 29L44 36M34 196L39 203L44 196M126 71H165M126 161H165M157 71V161M152 78L157 71L162 78M152 154L157 161L162 154M72 207V226M122 207V226M72 218H122M80 213L72 218L80 223M114 213L122 218L114 223"/>
      </g><g font-family="monospace" font-size="15" text-anchor="middle" fill="#174879"><text transform="translate(30 116) rotate(-90)">Ø52</text><text transform="translate(176 116) rotate(-90)">Ø25</text><text x="97" y="216">15</text></g></svg>
    </figure>
    <h2>${t('Technical data', 'Dane techniczne')}</h2>${specs.map(([label, value]) => `<section>${label}<span>${value}</span></section>`).join('')}
  </main>`;
}

// Locale-independent diagram: supplier catalog, Attricat and a linked part record.
export function promotion(mark) {
  return `<style>
    body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;gap:9vw;background:radial-gradient(ellipse at 50% 80%,#077dee,#004fb6);overflow:hidden}
    body:before{position:absolute;content:'';inset:0;background:radial-gradient(#fff3 1px,transparent 1.5px) 0 0/24px 24px}
    body:after{content:'';position:absolute;inset:auto 0;width:100%;border-top:1vh dashed #94d8ff}
    article,div{position:relative;z-index:1;display:grid;place-items:center;background:white;border-radius:3vh;width:22vw;height:37vh;box-shadow:0 2vh 6vh #002c6a66}
    div{width:30vw;height:30vw;max-width:60vh;max-height:60vh;border-radius:8vh}img{width:112%;position:absolute}
    article{background:#ecf6ff}article svg{height:28vh}aside{width:72%}i{display:block;height:3vh;margin:3vh 0;border-radius:1vh;background:#b1cce8}i:first-child{width:66%;background:#006ee0}i:last-child{width:85%}
  </style><article>${bearing}</article><div><img src="${mark}"></div><article><aside><i></i><i></i><i></i><i></i></aside></article>`;
}
