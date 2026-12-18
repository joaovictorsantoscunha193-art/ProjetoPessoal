// ===== PERFIL PÚBLICO DO ARTISTA (não precisa de login) =====
const idArtista = new URLSearchParams(location.search).get("id");

async function carregarArtista() {
  const cabecalho = document.getElementById("cabecalho");
  const resposta = await fetch(API + "/pf/artistas/" + idArtista);
  if (!resposta.ok) {
    cabecalho.textContent = "Artista não encontrado.";
    return;
  }
  const { artista, obras } = await resposta.json();
  const nome = artista.apelido || artista.nome;
  const vendidas = obras.filter((o) => o.vendida);
  const aVenda = obras.filter((o) => !o.vendida);

  // foto + nome + bio
  if (artista.avatarUrl) {
    const foto = criarElemento("img", "", "avatar");
    foto.src = artista.avatarUrl;
    foto.alt = "Foto do artista";
    cabecalho.append(foto);
  }
  const desde = new Date(artista.criadoEm).toLocaleDateString("pt-BR");
  const textos = criarElemento("div");
  textos.append(
    criarElemento("h2", nome),
    criarElemento("p", artista.bio || "Sem bio."),
    criarElemento("p", `No Pickart desde ${desde} · ${obras.length} obras · ${vendidas.length} vendidas`)
  );
  cabecalho.append(textos);
  document.title = "Pickart - " + nome;

  // obras
  const portfolio = document.getElementById("portfolio");
  const areaVendidas = document.getElementById("vendidas");
  for (const obra of aVenda) portfolio.append(criarCartao(obra));
  for (const obra of vendidas) areaVendidas.append(criarCartao(obra));
  if (!aVenda.length) portfolio.textContent = "Nenhuma obra à venda.";
  if (!vendidas.length) areaVendidas.textContent = "Nenhuma venda ainda.";
}

carregarArtista();
