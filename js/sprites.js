// Piksel cizimler (pets.js ve welcome.html kullanir)
const RBX_PET_SPRITES = (() => {
  // Piksel cizim -> SVG data URL (sitenin CSP'si img icin data:'ya izin veriyor)
  const sprite = (rows, colors) => {
    let rects = "";
    rows.forEach((row, y) =>
      [...row].forEach((c, x) => {
        if (colors[c]) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${colors[c]}"/>`;
      })
    );
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges">${rects}</svg>`;
    return "data:image/svg+xml," + encodeURIComponent(svg);
  };

  const CAT_BODY = [
    "..............d...d.",
    ".o...........dod.dod",
    "oo...........ooooooo",
    "o............okoooko",
    "oo...........ooopooo",
    ".oooooooooooooowwwo.",
    "..ooddooddooddooooo.",
    "..ooooooooooooooooo.",
    "..ooowwwwwwwwwwoooo.",
  ];
  const CAT_C = { o: "#f4a340", d: "#c76b1e", w: "#fff3e0", k: "#222", p: "#f48fb1" };
  const BUG_BODY = [
    "....rrrrr.....",
    "...rrkrrrrr...",
    "..rrrrrrkrrkk.",
    ".rrkrrrrrrrkkk",
    ".rrrrrkrrrrkwk",
    "..kkkkkkkkkkk.",
  ];
  const BUG_C = { r: "#e53935", k: "#1b1b1b", w: "#fff" };

  return {
    cat: [
      sprite([...CAT_BODY, "...oo..oo....oo..oo.", "...dd..dd....dd..dd."], CAT_C),
      sprite([...CAT_BODY, "....oo.oo...oo.oo...", "....dd.dd...dd.dd..."], CAT_C),
    ],
    bug: [
      sprite([...BUG_BODY, "..k..k..k.....", ".k..k..k......"], BUG_C),
      sprite([...BUG_BODY, "...k..k..k....", "...k..k..k...."], BUG_C),
    ],
  };
})();
