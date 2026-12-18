// ===== PROTEGER A PÁGINA (só cliente entra) =====
const usuario = exigirLogin("CLIENTE");

// ===== ELEMENTOS DA PÁGINA =====
const campoBusca = document.getElementById("campo-busca");
const filtroCategoria = document.getElementById("filtro-categoria");
const galeria = document.getElementById("galeria");

let artes = [];


// =====================================================
// GALERIA E BUSCA
// =====================================================

async function carregarArtes() {
  // primeiro mostra a lista guardada, para a tela não ficar vazia
  const guardada = sessionStorage.getItem("obras");
  if (guardada) {
    artes = JSON.parse(guardada);
    mostrarArtes();
  }

  // depois busca a lista nova no servidor
  try {
    const resposta = await fetch(API + "/obras");
    if (!resposta.ok) throw new Error();
    const nova = await resposta.text();
    if (nova === guardada) return; // nada mudou
    sessionStorage.setItem("obras", nova);
    artes = JSON.parse(nova);
  } catch {
    if (guardada) return;
    artes = [];
  }
  mostrarArtes();
}

function mostrarArtes() {
  const texto = campoBusca.value.toLowerCase();
  const categoria = filtroCategoria.value;
  galeria.innerHTML = "";
  let achou = false;

  for (const arte of artes) {
    const achouTexto =
      arte.titulo.toLowerCase().includes(texto) ||
      `${arte.artista.nome} ${arte.artista.apelido || ""}`.toLowerCase().includes(texto);
    const achouCategoria = categoria === "" || arte.categoria === categoria;

    if (achouTexto && achouCategoria) {
      galeria.appendChild(criarCartao(arte));
      achou = true;
    }
  }

  if (!achou) {
    galeria.textContent = "Nenhuma arte encontrada.";
  }
}

campoBusca.addEventListener("input", mostrarArtes);
filtroCategoria.addEventListener("change", mostrarArtes);


// =====================================================
// INICIAR A PÁGINA
// =====================================================

if (usuario) {
  document.getElementById("btn-perfil").addEventListener("click", () => {
   window.location.href = "perfil.html";
  });

  document.getElementById("nome-usuario").textContent = "Olá, " + usuario.nome;
  document.getElementById("btn-sair").addEventListener("click", sair);
  document.getElementById("btn-inicio").addEventListener("click", () => {
    window.location.href = "index.html";
  });
  carregarArtes();
}
if (usuario) carregarCompras();
