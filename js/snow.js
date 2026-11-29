// Camada de dados. Hoje usa claude.use('db'), que só existe dentro do Claude.
// Fora dele (Netlify) cai no modo local: sem reservas compartilhadas.
// Para um banco real, troque apenas as funções deste arquivo.
const RifaDB = (() => {
  let col = null;

  async function init() {
    let owner = false;
    try {
      const u = await claude.use("user");
      owner = (await u?.isOwner()) ?? false;
      col = (await claude.use("db")).collection("numeros");
    } catch (e) {
      col = null;
      console.warn(
        "Banco compartilhado indisponível: modo local, reservas não são compartilhadas.",
      );
    }
    return { shared: !!col, owner };
  }

  const subscribe = (cb) =>
    col &&
    col.onSnapshot(
      (s) => cb(s.docs.map((d) => d.data())),
      () => {},
    );
  const doc = (n) => col.doc("n" + n);

  return {
    init,
    subscribe,
    reserve: async (nums, nome, tel) => {
      if (!col) return;
      for (const n of nums)
        await doc(n).set({ n, nome, tel, status: "reservado", t: Date.now() });
    },
    confirm: (n) => doc(n).update({ status: "pago" }),
    undo: (n) => doc(n).update({ status: "reservado" }),
    release: (n) => doc(n).delete(),
  };
})();
