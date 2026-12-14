rbxPageLang();
// Onizlemedeki kedi ve bocek: kare kare yurume
for (const [id, frames] of [["cat", RBX_PET_SPRITES.cat], ["bug", RBX_PET_SPRITES.bug]]) {
  const img = document.getElementById(id);
  let f = 0;
  img.src = frames[0];
  setInterval(() => (img.src = frames[(f ^= 1)]), 180);
}
